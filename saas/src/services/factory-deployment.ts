/**
 * Factory合约部署服务
 * 仅供SaaS管理员使用，部署全局Factory合约
 */
import { ethers } from 'ethers';
import { createLogger } from '../utils/logger';
import { CryptoUtils } from '../utils/crypto';
import { GlobalContract } from '../models/contracts';
import config from '../config';
import { abiLoader } from '../config/abi-config';

const logger = createLogger('FactoryDeployment');

// 支持的链配置
export interface ChainConfig {
  chainId: string;
  name: string;
  slip44: number;
  evmChainId?: number;
  rpcUrl: string;
  gasPrice?: string | null; // 允许null表示动态获取
  gasLimit?: string;
  deployerPrivateKey: string; // SaaS管理员部署私钥
}

// Factory合约ABI - 从文件加载
const FACTORY_ABI = abiLoader.loadABI('GlobalWalletFactory');

export class FactoryDeploymentService {
  private chainConfigs: Map<string, ChainConfig> = new Map();

  constructor() {
    this.initializeChainConfigs();
  }

  /**
   * 初始化链配置 (使用SLIP44标准ChainId)
   */
  private initializeChainConfigs() {
    // 以太坊主网 (SLIP44: 60)
    this.chainConfigs.set('60', {
      chainId: '60',
      name: 'Ethereum Mainnet',
      slip44: 60,
      evmChainId: 1,
      rpcUrl: process.env.ETH_RPC_URL || 'https://eth-mainnet.g.alchemy.com/v2/your-api-key',
      gasPrice: null, // 动态获取
      deployerPrivateKey: process.env.SAAS_DEPLOYER_ETH_PRIVATE_KEY || ''
    });

    // BSC主网 (SLIP44: 714, EVM Chain ID: 56)
    this.chainConfigs.set('714', {
      chainId: '714',
      name: 'BSC Mainnet',
      slip44: 714,
      evmChainId: 56,
      rpcUrl: process.env.BSC_RPC_URL || 'https://bsc-dataseed.binance.org/',
      gasPrice: null, // 动态获取
      deployerPrivateKey: process.env.SAAS_DEPLOYER_BSC_PRIVATE_KEY || ''
    });

    // BSC测试网 (ChainID: 97)
    this.chainConfigs.set('97', {
      chainId: '97',
      name: 'BSC Testnet',
      slip44: 714,
      evmChainId: 97,
      rpcUrl: process.env.BSC_TESTNET_RPC_URL || 'https://data-seed-prebsc-1-s1.binance.org:8545/',
      gasPrice: null, // 动态获取
      deployerPrivateKey: process.env.SAAS_DEPLOYER_BSC_PRIVATE_KEY || ''
    });

    // Polygon主网 (SLIP44: 966)
    this.chainConfigs.set('966', {
      chainId: '966',
      name: 'Polygon Mainnet',
      slip44: 966,
      evmChainId: 137,
      rpcUrl: process.env.POLYGON_RPC_URL || 'https://polygon-rpc.com',
      gasPrice: null, // 动态获取
      deployerPrivateKey: process.env.SAAS_DEPLOYER_POLYGON_PRIVATE_KEY || ''
    });

    // TRON主网 (SLIP44: 195)
    this.chainConfigs.set('195', {
      chainId: '195',
      name: 'TRON Mainnet',
      slip44: 195,
      evmChainId: undefined, // TRON不是EVM链
      rpcUrl: process.env.TRON_RPC_URL || 'https://api.trongrid.io',
      deployerPrivateKey: process.env.SAAS_DEPLOYER_TRON_PRIVATE_KEY || ''
    });

    // Arbitrum One (SLIP44: 9001)
    this.chainConfigs.set('9001', {
      chainId: '9001',
      name: 'Arbitrum One',
      slip44: 9001,
      evmChainId: 42161,
      rpcUrl: process.env.ARBITRUM_RPC_URL || 'https://arb1.arbitrum.io/rpc',
      gasPrice: null, // 动态获取
      deployerPrivateKey: process.env.SAAS_DEPLOYER_ARBITRUM_PRIVATE_KEY || ''
    });

    // Optimism (SLIP44: 614)
    this.chainConfigs.set('614', {
      chainId: '614',
      name: 'Optimism Mainnet',
      slip44: 614,
      evmChainId: 10,
      rpcUrl: process.env.OPTIMISM_RPC_URL || 'https://mainnet.optimism.io',
      gasPrice: null, // 动态获取
      deployerPrivateKey: process.env.SAAS_DEPLOYER_OPTIMISM_PRIVATE_KEY || ''
    });

    // 测试网配置 - Goerli (使用以太坊的SLIP44: 60, 但标记为测试网)
    this.chainConfigs.set('60-testnet', {
      chainId: '60-testnet',
      name: 'Goerli Testnet',
      slip44: 60,
      evmChainId: 5,
      rpcUrl: process.env.GOERLI_RPC_URL || 'https://goerli.infura.io/v3/your-api-key',
      deployerPrivateKey: process.env.SAAS_DEPLOYER_GOERLI_PRIVATE_KEY || ''
    });
  }

  /**
   * 部署Factory合约到指定链
   */
  async deployFactory(chainId: string, masterOperatorAddress?: string): Promise<{
    factoryAddress: string;
    deploymentTxHash: string;
    deployedAt: Date;
  }> {
    const chainConfig = this.chainConfigs.get(chainId);
    if (!chainConfig) {
      throw new Error(`不支持的链ID: ${chainId}`);
    }

    if (!chainConfig.deployerPrivateKey) {
      throw new Error(`链 ${chainId} 的部署私钥未配置`);
    }

    logger.info(`开始在 ${chainConfig.name} (${chainId}) 上部署Factory合约`);

    try {
      // 创建provider和signer
      const provider = new ethers.JsonRpcProvider(chainConfig.rpcUrl);
      const signer = new ethers.Wallet(chainConfig.deployerPrivateKey, provider);

      // 检查余额
      const balance = await provider.getBalance(signer.address);
      logger.info(`部署地址 ${signer.address} 余额: ${ethers.formatEther(balance)} ETH`);

      if (balance < ethers.parseEther('0.01')) {
        throw new Error('部署地址余额不足，至少需要0.01 ETH');
      }

      // Factory合约字节码（需要从编译结果获取）
      const factoryBytecode = await this.getFactoryBytecode();

      // 创建合约工厂
      const contractFactory = new ethers.ContractFactory(
        FACTORY_ABI,
        factoryBytecode,
        signer
      );

      // 获取当前链上Gas价格
      const feeData = await provider.getFeeData();
      logger.info(`链上Gas价格: ${feeData.gasPrice ? ethers.formatUnits(feeData.gasPrice, 'gwei') : 'N/A'} Gwei`);

      // 部署合约 - 使用链上Gas价格而不是硬编码
      const deployTx = await contractFactory.deploy({
        gasPrice: feeData.gasPrice || undefined, // 使用链上实际Gas价格
        gasLimit: 2000000 // 2M Gas足够部署Factory合约
      });

      logger.info(`Factory合约部署交易已发送: ${deployTx.deploymentTransaction()?.hash}`);

      // 等待部署确认
      const factoryContract = await deployTx.waitForDeployment();
      const factoryAddress = await factoryContract.getAddress();
      const deploymentTxHash = deployTx.deploymentTransaction()?.hash || '';

      logger.info(`Factory合约部署成功: ${factoryAddress}`);

      // 如果指定了masterOperator，设置权限
      if (masterOperatorAddress && masterOperatorAddress !== signer.address) {
        logger.info(`设置masterOperator: ${masterOperatorAddress}`);
        const factoryWithSigner = factoryContract.connect(signer) as any;
        const setOperatorTx = await factoryWithSigner.setMasterOperator(masterOperatorAddress);
        await setOperatorTx.wait();
        logger.info(`masterOperator设置成功`);
      }

      // 保存到数据库
      await this.saveFactoryDeployment(chainId, factoryAddress, deploymentTxHash);

      return {
        factoryAddress,
        deploymentTxHash,
        deployedAt: new Date()
      };

    } catch (error) {
      logger.error(`Factory合约部署失败:`, error);
      throw error;
    }
  }

  /**
   * 批量部署Factory到多条链
   */
  async deployFactoryToMultipleChains(
    chainIds: string[], 
    masterOperatorAddress?: string
  ): Promise<Map<string, any>> {
    const results = new Map();

    for (const chainId of chainIds) {
      try {
        logger.info(`开始部署Factory到链 ${chainId}`);
        const result = await this.deployFactory(chainId, masterOperatorAddress);
        results.set(chainId, { success: true, ...result });
        logger.info(`链 ${chainId} Factory部署成功`);
      } catch (error) {
        logger.error(`链 ${chainId} Factory部署失败:`, error);
        results.set(chainId, { 
          success: false, 
          error: error instanceof Error ? error.message : '未知错误' 
        });
      }
    }

    return results;
  }

  /**
   * 获取Factory合约字节码
   * 实际项目中应该从编译结果读取
   */
  private async getFactoryBytecode(): Promise<string> {
    try {
      const fs = require('fs');
      const path = require('path');
      
      // 合约编译结果路径
      const contractPath = path.join(__dirname, '../../../contracts/artifacts/contracts/GlobalWalletFactory.sol/GlobalWalletFactory.json');
      
      if (!fs.existsSync(contractPath)) {
        throw new Error(`合约编译结果不存在: ${contractPath}`);
      }
      
      const contractJson = JSON.parse(fs.readFileSync(contractPath, 'utf8'));
      
      if (!contractJson.bytecode) {
        throw new Error('合约字节码不存在于编译结果中');
      }
      
      return contractJson.bytecode;
    } catch (error) {
      logger.error('读取Factory合约字节码失败:', error);
      throw new Error(`无法读取Factory合约字节码: ${error instanceof Error ? error.message : '未知错误'}`);
    }
  }

  /**
   * 保存Factory部署信息到数据库
   */
  private async saveFactoryDeployment(
    chainId: string,
    contractAddress: string,
    deploymentTxHash: string
  ): Promise<void> {
    try {
      // 检查是否已存在活跃的Factory合约
      const existingFactory = await GlobalContract.findOne({
        where: {
          chainId,
          contractType: 'wallet_factory',
          status: 'active'
        }
      });

      if (existingFactory) {
        // 将旧的Factory设为deprecated
        await existingFactory.update({ status: 'deprecated' });
        logger.info(`已将旧Factory合约设为deprecated: ${existingFactory.contractAddress}`);
      }

      // 创建新的Factory记录
      await GlobalContract.create({
        chainId,
        contractType: 'wallet_factory',
        contractAddress,
        deployedAt: new Date(),
        version: '1.0.0',
        status: 'active'
      });

      logger.info(`Factory部署信息已保存到数据库`);

    } catch (error) {
      logger.error('保存Factory部署信息失败:', error);
      throw error;
    }
  }

  /**
   * 获取链上活跃的Factory合约地址
   */
  async getActiveFactory(chainId: string): Promise<string | null> {
    try {
      const factory = await GlobalContract.findOne({
        where: {
          chainId,
          contractType: 'wallet_factory',
          status: 'active'
        }
      });

      return factory?.contractAddress || null;
    } catch (error) {
      logger.error(`获取活跃Factory失败:`, error);
      return null;
    }
  }

  /**
   * 验证Factory合约状态
   */
  async verifyFactory(chainId: string): Promise<{
    isValid: boolean;
    factoryAddress?: string;
    masterOperator?: string;
    totalWallets?: number;
    error?: string;
  }> {
    try {
      const factoryAddress = await this.getActiveFactory(chainId);
      if (!factoryAddress) {
        return { isValid: false, error: 'Factory合约未部署' };
      }

      const chainConfig = this.chainConfigs.get(chainId);
      if (!chainConfig) {
        return { isValid: false, error: '不支持的链ID' };
      }

      // 连接到Factory合约
      const provider = new ethers.JsonRpcProvider(chainConfig.rpcUrl);
      const factoryContract = new ethers.Contract(factoryAddress, FACTORY_ABI, provider);

      // 获取合约状态
      const masterOperator = await factoryContract.masterOperator();
      const totalWallets = await factoryContract.totalWallets();

      logger.info(`Factory合约验证成功: ${factoryAddress}`);
      logger.info(`Master Operator: ${masterOperator}`);
      logger.info(`Total Wallets: ${totalWallets.toString()}`);

      return {
        isValid: true,
        factoryAddress,
        masterOperator,
        totalWallets: Number(totalWallets)
      };

    } catch (error) {
      logger.error(`Factory合约验证失败:`, error);
      return { 
        isValid: false, 
        error: error instanceof Error ? error.message : '验证失败' 
      };
    }
  }

  /**
   * 获取所有链的Factory状态
   */
  async getAllFactoryStatus(): Promise<Map<string, any>> {
    const statusMap = new Map();

    for (const [chainId, chainConfig] of this.chainConfigs) {
      try {
        const status = await this.verifyFactory(chainId);
        statusMap.set(chainId, {
          chainName: chainConfig.name,
          ...status
        });
      } catch (error) {
        statusMap.set(chainId, {
          chainName: chainConfig.name,
          isValid: false,
          error: error instanceof Error ? error.message : '未知错误'
        });
      }
    }

    return statusMap;
  }

  /**
   * 更新Factory的masterOperator
   */
  async updateMasterOperator(chainId: string, newOperatorAddress: string): Promise<void> {
    const chainConfig = this.chainConfigs.get(chainId);
    if (!chainConfig) {
      throw new Error(`不支持的链ID: ${chainId}`);
    }

    const factoryAddress = await this.getActiveFactory(chainId);
    if (!factoryAddress) {
      throw new Error('Factory合约未部署');
    }

    try {
      const provider = new ethers.JsonRpcProvider(chainConfig.rpcUrl);
      const signer = new ethers.Wallet(chainConfig.deployerPrivateKey, provider);
      const factoryContract = new ethers.Contract(factoryAddress, FACTORY_ABI, signer);

      const tx = await factoryContract.setMasterOperator(newOperatorAddress);
      await tx.wait();

      logger.info(`Factory masterOperator已更新: ${newOperatorAddress}`);

    } catch (error) {
      logger.error(`更新masterOperator失败:`, error);
      throw error;
    }
  }
}

export const factoryDeploymentService = new FactoryDeploymentService();
