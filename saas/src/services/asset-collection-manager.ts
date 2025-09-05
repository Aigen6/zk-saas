/**
 * 资产归集管理器
 * 负责扫描企业钱包资产并执行归集操作
 * 使用现有的数据库结构和服务
 */

import { ethers } from 'ethers';
import { logger } from '../utils/logger';
import { ChainConfig } from '../utils/chain-config';
import { TokenUtils } from '../utils/token-utils';
import { BlockchainMonitor } from './blockchain-monitor';
import { EnterpriseContract } from '../models/contracts';
import { SecureTransfer } from './secure-transfer';
import { WalletGeneration } from './wallet-generation';

export interface AssetInfo {
  chainId: number;
  tokenAddress: string;
  tokenSymbol: string;
  balance: string;
  balanceFormatted: string;
  decimals: number;
  walletAddress: string;
  isNative: boolean;
}

export interface CollectionResult {
  enterpriseId: string;
  totalAssetsScanned: number;
  assetsCollected: number;
  totalAmountCollected: string;
  transactions: CollectionTransaction[];
  skippedAssets: SkippedAsset[];
  errors: string[];
  timestamp: Date;
}

export interface CollectionTransaction {
  chainId: number;
  tokenAddress: string;
  tokenSymbol: string;
  fromWallet: string;
  toContract: string;
  amount: string;
  amountFormatted: string;
  txHash: string;
  gasUsed: string;
  status: 'pending' | 'confirmed' | 'failed';
}

export interface SkippedAsset {
  walletAddress: string;
  tokenAddress: string;
  tokenSymbol: string;
  balance: string;
  reason: 'below_threshold' | 'gas_insufficient' | 'token_blacklisted' | 'wallet_locked';
}

export interface EnterpriseCollectionConfig {
  collectionEnabled: boolean;
  minCollectionThreshold: { [tokenSymbol: string]: string };
  gasLimitMultiplier: number;
  maxGasPrice: string;
  blacklistedTokens: string[];
  whitelistedChains: number[];
  collectionPriority: 'balance_desc' | 'balance_asc' | 'gas_optimal';
}

export class AssetCollectionManager {
  private chainConfig: ChainConfig;
  private tokenUtils: TokenUtils;
  private blockchainMonitor: BlockchainMonitor;
  private secureTransfer: SecureTransfer;
  private walletGeneration: WalletGeneration;
  private providers: Map<number, ethers.JsonRpcProvider> = new Map();

  constructor(
    chainConfig: ChainConfig,
    tokenUtils: TokenUtils,
    blockchainMonitor: BlockchainMonitor,
    secureTransfer: SecureTransfer,
    walletGeneration: WalletGeneration
  ) {
    this.chainConfig = chainConfig;
    this.tokenUtils = tokenUtils;
    this.blockchainMonitor = blockchainMonitor;
    this.secureTransfer = secureTransfer;
    this.walletGeneration = walletGeneration;
    this.initializeProviders();
  }

  /**
   * 初始化区块链提供者
   */
  private initializeProviders(): void {
    const supportedChains = this.chainConfig.getSupportedChains();
    
    for (const chainId of supportedChains) {
      const chainInfo = this.chainConfig.getChainInfo(chainId);
      if (chainInfo?.rpcUrl) {
        this.providers.set(chainId, new ethers.JsonRpcProvider(chainInfo.rpcUrl));
      }
    }
    
    logger.info(`🔗 初始化了 ${this.providers.size} 个区块链提供者`);
  }

  /**
   * 执行企业资产归集
   */
  public async collectEnterpriseAssets(
    enterpriseId: string,
    globalMinAmount: string,
    config: EnterpriseCollectionConfig
  ): Promise<CollectionResult> {
    logger.info(`🏢 开始执行企业资产归集 - 企业ID: ${enterpriseId}`);

    const result: CollectionResult = {
      enterpriseId,
      totalAssetsScanned: 0,
      assetsCollected: 0,
      totalAmountCollected: '0',
      transactions: [],
      skippedAssets: [],
      errors: [],
      timestamp: new Date()
    };

    try {
      // 1. 获取企业所有钱包地址
      const walletAddresses = await this.getEnterpriseWallets(enterpriseId);
      logger.info(`📊 企业 ${enterpriseId} 共有 ${walletAddresses.length} 个钱包`);

      // 2. 扫描所有钱包的资产
      const allAssets: AssetInfo[] = [];
      for (const walletAddress of walletAddresses) {
        const walletAssets = await this.scanWalletAssets(walletAddress, config.whitelistedChains);
        allAssets.push(...walletAssets);
      }

      result.totalAssetsScanned = allAssets.length;
      logger.info(`📊 总共扫描到 ${allAssets.length} 个资产`);

      // 3. 过滤需要归集的资产
      const assetsToCollect = await this.filterAssetsForCollection(
        allAssets,
        globalMinAmount,
        config
      );

      logger.info(`📊 需要归集的资产: ${assetsToCollect.length} 个`);

      // 4. 按优先级排序
      const sortedAssets = this.sortAssetsByPriority(assetsToCollect, config.collectionPriority);

      // 5. 执行归集操作
      for (const asset of sortedAssets) {
        try {
          const transaction = await this.executeAssetCollection(asset, enterpriseId, config);
          if (transaction) {
            result.transactions.push(transaction);
            result.assetsCollected++;
            
            // 累加归集金额
            const currentTotal = ethers.parseUnits(result.totalAmountCollected || '0', 18);
            const assetAmount = ethers.parseUnits(asset.balance, asset.decimals);
            const newTotal = currentTotal + assetAmount;
            result.totalAmountCollected = ethers.formatUnits(newTotal, 18);
          }
        } catch (error) {
          const errorMsg = `归集资产失败 ${asset.tokenSymbol} from ${asset.walletAddress}: ${error instanceof Error ? error.message : String(error)}`;
          logger.error(errorMsg);
          result.errors.push(errorMsg);
        }
      }

      logger.info(`✅ 企业 ${enterpriseId} 资产归集完成 - 归集了 ${result.assetsCollected} 个资产`);

    } catch (error) {
      const errorMsg = `企业资产归集失败: ${error instanceof Error ? error.message : String(error)}`;
      logger.error(errorMsg);
      result.errors.push(errorMsg);
    }

    return result;
  }

  /**
   * 获取企业所有钱包地址
   */
  private async getEnterpriseWallets(enterpriseId: string): Promise<string[]> {
    try {
      logger.info(`📋 获取企业 ${enterpriseId} 的钱包地址列表`);
      
      // 使用现有的WalletGeneration服务获取企业钱包地址
      const walletAddresses = await this.walletGeneration.getEnterpriseWalletAddresses(enterpriseId);
      
      logger.info(`📊 企业 ${enterpriseId} 共有 ${walletAddresses.length} 个钱包地址`);
      return walletAddresses;
      
    } catch (error) {
      logger.error(`获取企业钱包地址失败:`, error);
      return [];
    }
  }

  /**
   * 扫描钱包资产
   */
  private async scanWalletAssets(walletAddress: string, whitelistedChains: number[]): Promise<AssetInfo[]> {
    const assets: AssetInfo[] = [];
    
    for (const chainId of whitelistedChains) {
      const provider = this.providers.get(chainId);
      if (!provider) {
        continue;
      }

      try {
        // 扫描原生代币余额
        const nativeBalance = await provider.getBalance(walletAddress);
        if (nativeBalance > 0n) {
          const chainInfo = this.chainConfig.getChainInfo(chainId);
          assets.push({
            chainId,
            tokenAddress: ethers.ZeroAddress,
            tokenSymbol: chainInfo?.nativeCurrency.symbol || 'ETH',
            balance: nativeBalance.toString(),
            balanceFormatted: ethers.formatEther(nativeBalance),
            decimals: 18,
            walletAddress,
            isNative: true
          });
        }

        // 扫描ERC20代币余额
        const erc20Assets = await this.scanERC20Assets(walletAddress, chainId, provider);
        assets.push(...erc20Assets);

      } catch (error) {
        logger.error(`扫描钱包 ${walletAddress} 在链 ${chainId} 上的资产失败:`, error);
      }
    }

    return assets;
  }

  /**
   * 扫描ERC20代币资产
   */
  private async scanERC20Assets(
    walletAddress: string,
    chainId: number,
    provider: ethers.JsonRpcProvider
  ): Promise<AssetInfo[]> {
    const assets: AssetInfo[] = [];
    
    // 获取该链上的主要代币列表
    const popularTokens = this.tokenUtils.getPopularTokens(chainId);
    
    for (const tokenInfo of popularTokens) {
      try {
        const tokenContract = new ethers.Contract(
          tokenInfo.address,
          [
            'function balanceOf(address) view returns (uint256)',
            'function symbol() view returns (string)',
            'function decimals() view returns (uint8)'
          ],
          provider
        );

        const balance = await tokenContract.balanceOf(walletAddress);
        if (balance > 0n) {
          const symbol = await tokenContract.symbol();
          const decimals = await tokenContract.decimals();
          
          assets.push({
            chainId,
            tokenAddress: tokenInfo.address,
            tokenSymbol: symbol,
            balance: balance.toString(),
            balanceFormatted: ethers.formatUnits(balance, decimals),
            decimals,
            walletAddress,
            isNative: false
          });
        }
      } catch (error) {
        // 忽略单个代币的查询错误
        logger.debug(`查询代币 ${tokenInfo.address} 余额失败:`, error);
      }
    }

    return assets;
  }

  /**
   * 过滤需要归集的资产
   */
  private async filterAssetsForCollection(
    assets: AssetInfo[],
    globalMinAmount: string,
    config: EnterpriseCollectionConfig
  ): Promise<AssetInfo[]> {
    const filtered: AssetInfo[] = [];
    
    for (const asset of assets) {
      // 检查是否在黑名单
      if (config.blacklistedTokens.includes(asset.tokenAddress.toLowerCase())) {
        this.addSkippedAsset(asset, 'token_blacklisted');
        continue;
      }

      // 检查金额阈值
      const minThreshold = config.minCollectionThreshold[asset.tokenSymbol] || globalMinAmount;
      const minAmount = ethers.parseUnits(minThreshold, asset.decimals);
      const assetBalance = ethers.parseUnits(asset.balance, asset.decimals);
      
      if (assetBalance < minAmount) {
        this.addSkippedAsset(asset, 'below_threshold');
        continue;
      }

      // 检查gas费用是否足够
      if (!(await this.hasSufficientGasForCollection(asset, config))) {
        this.addSkippedAsset(asset, 'gas_insufficient');
        continue;
      }

      filtered.push(asset);
    }

    return filtered;
  }

  /**
   * 检查是否有足够的gas进行归集
   */
  private async hasSufficientGasForCollection(
    asset: AssetInfo,
    config: EnterpriseCollectionConfig
  ): Promise<boolean> {
    const provider = this.providers.get(asset.chainId);
    if (!provider) {
      return false;
    }

    try {
      // 估算gas费用
      const gasPrice = await provider.getFeeData();
      const estimatedGas = asset.isNative ? 21000n : 65000n; // 基础估算
      const maxGasPrice = ethers.parseUnits(config.maxGasPrice, 'gwei');
      
      const totalGasCost = estimatedGas * (gasPrice.gasPrice || maxGasPrice);
      
      // 检查原生代币余额是否足够支付gas
      const nativeBalance = await provider.getBalance(asset.walletAddress);
      
      return nativeBalance >= totalGasCost;
    } catch (error) {
      logger.error('检查gas费用失败:', error);
      return false;
    }
  }

  /**
   * 按优先级排序资产
   */
  private sortAssetsByPriority(assets: AssetInfo[], priority: string): AssetInfo[] {
    switch (priority) {
      case 'balance_desc':
        return assets.sort((a, b) => {
          const aBalance = ethers.parseUnits(a.balance, a.decimals);
          const bBalance = ethers.parseUnits(b.balance, b.decimals);
          return aBalance > bBalance ? -1 : 1;
        });
      
      case 'balance_asc':
        return assets.sort((a, b) => {
          const aBalance = ethers.parseUnits(a.balance, a.decimals);
          const bBalance = ethers.parseUnits(b.balance, b.decimals);
          return aBalance < bBalance ? -1 : 1;
        });
      
      case 'gas_optimal':
        // 优先归集原生代币（gas成本更低）
        return assets.sort((a, b) => {
          if (a.isNative && !b.isNative) return -1;
          if (!a.isNative && b.isNative) return 1;
          return 0;
        });
      
      default:
        return assets;
    }
  }

  /**
   * 执行单个资产的归集
   */
  private async executeAssetCollection(
    asset: AssetInfo,
    enterpriseId: string,
    config: EnterpriseCollectionConfig
  ): Promise<CollectionTransaction | null> {
    logger.info(`💰 开始归集资产: ${asset.tokenSymbol} from ${asset.walletAddress}`);

    const provider = this.providers.get(asset.chainId);
    if (!provider) {
      throw new Error(`未找到链 ${asset.chainId} 的提供者`);
    }

    try {
      // 获取企业合约地址
      const enterpriseContractAddress = await this.getEnterpriseContractAddress(enterpriseId, asset.chainId);
      if (!enterpriseContractAddress) {
        throw new Error(`未找到企业在链 ${asset.chainId} 上的合约地址`);
      }

      // 构建交易
      let transaction;
      if (asset.isNative) {
        // 原生代币转账
        transaction = await this.buildNativeTransferTransaction(asset, enterpriseContractAddress, config);
      } else {
        // ERC20代币转账
        transaction = await this.buildERC20TransferTransaction(asset, enterpriseContractAddress, config);
      }

      // 执行交易
      const txResponse = await this.executeTransaction(transaction, asset.walletAddress);
      
      const collectionTx: CollectionTransaction = {
        chainId: asset.chainId,
        tokenAddress: asset.tokenAddress,
        tokenSymbol: asset.tokenSymbol,
        fromWallet: asset.walletAddress,
        toContract: enterpriseContractAddress,
        amount: asset.balance,
        amountFormatted: asset.balanceFormatted,
        txHash: txResponse.hash,
        gasUsed: '0', // 将在交易确认后更新
        status: 'pending'
      };

      // 监控交易状态
      this.monitorTransactionStatus(collectionTx);

      logger.info(`✅ 资产归集交易已提交: ${txResponse.hash}`);
      return collectionTx;

    } catch (error) {
      logger.error(`❌ 资产归集失败:`, error);
      throw error;
    }
  }

  /**
   * 获取企业合约地址
   */
  private async getEnterpriseContractAddress(enterpriseId: string, chainId: number): Promise<string | null> {
    try {
      logger.info(`🔍 查询企业 ${enterpriseId} 在链 ${chainId} 上的合约地址`);
      
      // 从数据库查询企业合约信息
      const contract = await EnterpriseContract.findOne({
        where: {
          enterpriseId,
          chainId: chainId.toString(),
          status: 'active'
        }
      });
      
      if (!contract) {
        logger.warn(`未找到企业 ${enterpriseId} 在链 ${chainId} 上的活跃合约`);
        return null;
      }
      
      logger.info(`✅ 找到企业合约地址: ${contract.collectorContract}`);
      return contract.collectorContract;
      
    } catch (error) {
      logger.error(`查询企业合约地址失败:`, error);
      return null;
    }
  }

  /**
   * 构建原生代币转账交易
   */
  private async buildNativeTransferTransaction(
    asset: AssetInfo,
    toAddress: string,
    config: EnterpriseCollectionConfig
  ): Promise<any> {
    const provider = this.providers.get(asset.chainId)!;
    const gasPrice = await provider.getFeeData();
    
    // 预留gas费用
    const estimatedGas = 21000n;
    const gasCost = estimatedGas * (gasPrice.gasPrice || 0n);
    const transferAmount = ethers.parseUnits(asset.balance, asset.decimals) - gasCost;
    
    if (transferAmount <= 0n) {
      throw new Error('余额不足以支付gas费用');
    }

    return {
      to: toAddress,
      value: transferAmount,
      gasLimit: estimatedGas * BigInt(config.gasLimitMultiplier),
      gasPrice: gasPrice.gasPrice
    };
  }

  /**
   * 构建ERC20代币转账交易
   */
  private async buildERC20TransferTransaction(
    asset: AssetInfo,
    toAddress: string,
    config: EnterpriseCollectionConfig
  ): Promise<any> {
    const tokenContract = new ethers.Interface([
      'function transfer(address to, uint256 amount) returns (bool)'
    ]);

    const data = tokenContract.encodeFunctionData('transfer', [
      toAddress,
      ethers.parseUnits(asset.balance, asset.decimals)
    ]);

    const provider = this.providers.get(asset.chainId)!;
    const gasPrice = await provider.getFeeData();

    return {
      to: asset.tokenAddress,
      data,
      gasLimit: BigInt(65000 * config.gasLimitMultiplier),
      gasPrice: gasPrice.gasPrice
    };
  }

  /**
   * 执行交易
   */
  private async executeTransaction(transaction: any, fromAddress: string): Promise<any> {
    try {
      logger.info(`📝 执行交易 from ${fromAddress}`);
      
      // 使用现有的SecureTransfer服务执行安全转账
      // 这里需要构建转账请求并使用安全转账服务
      const transferRequest = {
        fromAddress,
        toAddress: transaction.to,
        amount: transaction.value ? ethers.formatEther(transaction.value) : '0',
        tokenAddress: transaction.to === transaction.to ? ethers.ZeroAddress : transaction.to,
        chainId: await this.getChainIdFromAddress(fromAddress),
        gasLimit: transaction.gasLimit?.toString(),
        gasPrice: transaction.gasPrice?.toString()
      };
      
      // 使用安全转账服务执行交易
      const result = await this.secureTransfer.executeTransfer(transferRequest);
      
      return {
        hash: result.transactionHash,
        wait: async () => ({ 
          status: result.status === 'success' ? 1 : 0, 
          gasUsed: result.gasUsed || '21000' 
        })
      };
      
    } catch (error) {
      logger.error(`执行交易失败:`, error);
      throw error;
    }
  }

  /**
   * 根据地址获取链ID
   */
  private async getChainIdFromAddress(address: string): Promise<number> {
    // TODO: 实现根据地址查询链ID的逻辑
    // 可以从企业合约记录中查询
    return 56; // 临时返回BSC链ID
  }

  /**
   * 监控交易状态
   */
  private monitorTransactionStatus(transaction: CollectionTransaction): void {
    // 使用区块链监控服务来跟踪交易状态
    this.blockchainMonitor.watchTransaction(
      transaction.chainId,
      transaction.txHash,
      (status, receipt) => {
        transaction.status = status === 'confirmed' ? 'confirmed' : 'failed';
        if (receipt) {
          transaction.gasUsed = receipt.gasUsed.toString();
        }
        logger.info(`📊 交易状态更新: ${transaction.txHash} - ${transaction.status}`);
      }
    );
  }

  /**
   * 添加跳过的资产记录
   */
  private addSkippedAsset(asset: AssetInfo, reason: SkippedAsset['reason']): void {
    // 这里可以记录到结果中，在主方法中处理
    logger.debug(`⏭️ 跳过资产: ${asset.tokenSymbol} from ${asset.walletAddress}, 原因: ${reason}`);
  }
}
