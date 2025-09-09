/**
 * 钱包生成服务
 * 通过Factory合约为用户生成钱包地址
 */
import { ethers } from 'ethers';
import { createLogger } from '../utils/logger';
import { UserWallet } from '../models/index';
import { enterpriseDeploymentService } from './enterprise-deployment';
import { factoryDeploymentService } from './factory-deployment';
import { abiLoader } from '../config/abi-config';

const logger = createLogger('WalletGeneration');

// Factory合约ABI - 从文件加载
const FACTORY_ABI = abiLoader.loadABI('GlobalWalletFactory');

export interface WalletGenerationRequest {
  uid: string;
  enterpriseId: string;
  chainId: string;
  deterministic?: boolean; // 是否使用确定性地址
}

export interface GeneratedWallet {
  address: string;
  txHash: string;
  createdAt: Date;
}

export interface PredictedWallet {
  address: string;
  isDeployed: boolean;
}

export class WalletGenerationService {
  private chainConfigs: Map<string, any> = new Map();
  private gasPriceCache: Map<string, { price: bigint; timestamp: number }> = new Map();
  private readonly GAS_PRICE_CACHE_TTL = 30000; // 30秒缓存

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
      masterOperatorPrivateKey: process.env.MASTER_OPERATOR_ETH_PRIVATE_KEY || ''
    });

    // BSC测试网 (ChainID: 97)
    this.chainConfigs.set('97', {
      chainId: '97',
      name: 'BSC Testnet',
      slip44: 714,
      evmChainId: 97,
      rpcUrl: process.env.BSC_TESTNET_RPC_URL || 'https://data-seed-prebsc-1-s1.binance.org:8545/',
      gasPrice: null, // 动态获取
      masterOperatorPrivateKey: process.env.MASTER_OPERATOR_BSC_PRIVATE_KEY || ''
    });

    // BSC主网 (SLIP44: 714)
    this.chainConfigs.set('714', {
      chainId: '714',
      name: 'BSC Mainnet',
      slip44: 714,
      evmChainId: 56,
      rpcUrl: process.env.BSC_MAINNET_RPC_URL || 'https://bsc-dataseed1.binance.org/',
      gasPrice: null, // 动态获取
      masterOperatorPrivateKey: process.env.MASTER_OPERATOR_BSC_PRIVATE_KEY || ''
    });

    // Polygon主网 (SLIP44: 966)
    this.chainConfigs.set('966', {
      chainId: '966',
      name: 'Polygon Mainnet',
      slip44: 966,
      evmChainId: 137,
      rpcUrl: process.env.POLYGON_RPC_URL || 'https://polygon-rpc.com',
      gasPrice: null, // 动态获取
      masterOperatorPrivateKey: process.env.MASTER_OPERATOR_POLYGON_PRIVATE_KEY || ''
    });

    // TRON主网 (SLIP44: 195)
    this.chainConfigs.set('195', {
      chainId: '195',
      name: 'TRON Mainnet',
      slip44: 195,
      evmChainId: undefined, // TRON不是EVM链
      rpcUrl: process.env.TRON_RPC_URL || 'https://api.trongrid.io',
      masterOperatorPrivateKey: process.env.MASTER_OPERATOR_TRON_PRIVATE_KEY || ''
    });

    // Arbitrum One (SLIP44: 9001)
    this.chainConfigs.set('9001', {
      chainId: '9001',
      name: 'Arbitrum One',
      slip44: 9001,
      evmChainId: 42161,
      rpcUrl: process.env.ARBITRUM_RPC_URL || 'https://arb1.arbitrum.io/rpc',
      gasPrice: null, // 动态获取
      masterOperatorPrivateKey: process.env.MASTER_OPERATOR_ARBITRUM_PRIVATE_KEY || ''
    });

    // Optimism (SLIP44: 614)
    this.chainConfigs.set('614', {
      chainId: '614',
      name: 'Optimism Mainnet',
      slip44: 614,
      evmChainId: 10,
      rpcUrl: process.env.OPTIMISM_RPC_URL || 'https://mainnet.optimism.io',
      gasPrice: null, // 动态获取
      masterOperatorPrivateKey: process.env.MASTER_OPERATOR_OPTIMISM_PRIVATE_KEY || ''
    });

    // 测试网配置 - Goerli (使用以太坊的SLIP44: 60, 但标记为测试网)
    this.chainConfigs.set('60-testnet', {
      chainId: '60-testnet',
      name: 'Goerli Testnet',
      slip44: 60,
      evmChainId: 5,
      rpcUrl: process.env.GOERLI_RPC_URL || 'https://goerli.infura.io/v3/your-api-key',
      masterOperatorPrivateKey: process.env.MASTER_OPERATOR_GOERLI_PRIVATE_KEY || ''
    });
  }

  /**
   * 动态获取链的Gas价格（带缓存）
   */
  private async getDynamicGasPrice(chainId: string): Promise<bigint> {
    const chainConfig = this.chainConfigs.get(chainId);
    if (!chainConfig || !chainConfig.rpcUrl) {
      throw new Error(`不支持的链ID: ${chainId}`);
    }

    // 检查缓存
    const cached = this.gasPriceCache.get(chainId);
    const now = Date.now();
    if (cached && (now - cached.timestamp) < this.GAS_PRICE_CACHE_TTL) {
      logger.debug(`使用缓存的Gas价格 (${chainId}): ${ethers.formatUnits(cached.price, 'gwei')} Gwei`);
      return cached.price;
    }

    try {
      // 创建provider并获取Gas价格
      const provider = new ethers.JsonRpcProvider(chainConfig.rpcUrl);
      const feeData = await provider.getFeeData();
      
      let gasPrice: bigint;
      if (feeData.gasPrice) {
        gasPrice = feeData.gasPrice;
      } else if (feeData.maxFeePerGas) {
        // EIP-1559网络，使用maxFeePerGas
        gasPrice = feeData.maxFeePerGas;
      } else {
        // 回退到默认值
        gasPrice = BigInt('1000000000'); // 1 Gwei
        logger.warn(`无法获取链 ${chainId} 的Gas价格，使用默认值: 1 Gwei`);
      }

      // 添加10%的缓冲区以确保交易成功
      const bufferedGasPrice = (gasPrice * 110n) / 100n;

      // 缓存结果
      this.gasPriceCache.set(chainId, {
        price: bufferedGasPrice,
        timestamp: now
      });

      logger.info(`获取链 ${chainId} 的Gas价格: ${ethers.formatUnits(gasPrice, 'gwei')} Gwei (缓冲后: ${ethers.formatUnits(bufferedGasPrice, 'gwei')} Gwei)`);
      return bufferedGasPrice;

    } catch (error) {
      logger.error(`获取链 ${chainId} 的Gas价格失败:`, error);
      
      // 使用保守的默认值
      const fallbackGasPrice = BigInt('2000000000'); // 2 Gwei
      logger.warn(`使用回退Gas价格: ${ethers.formatUnits(fallbackGasPrice, 'gwei')} Gwei`);
      
      return fallbackGasPrice;
    }
  }

  /**
   * 为用户生成钱包地址
   */
  async generateWalletForUser(request: WalletGenerationRequest): Promise<GeneratedWallet> {
    const { uid, enterpriseId, chainId, deterministic = true } = request;

    // 检查是否已存在钱包
    const existingWallet = await UserWallet.findOne({
      where: {
        uid,
        enterpriseId,
        chainId,
        status: 'active'
      }
    });

    if (existingWallet) {
      logger.info(`用户 ${uid} 在链 ${chainId} 上已有钱包: ${existingWallet.address}`);
      return {
        address: existingWallet.address,
        txHash: '', // 已存在的钱包没有新的交易哈希
        createdAt: existingWallet.createdAt
      };
    }

    logger.info(`开始为用户 ${uid} 在链 ${chainId} 上生成钱包`);

    // 添加小延迟避免连续交易nonce冲突
    await new Promise(resolve => setTimeout(resolve, 500));

    try {
      // 获取链配置
      const chainConfig = this.chainConfigs.get(chainId);
      if (!chainConfig) {
        throw new Error(`不支持的链ID: ${chainId}`);
      }

      if (!chainConfig.masterOperatorPrivateKey) {
        throw new Error(`链 ${chainId} 的MasterOperator私钥未配置`);
      }

      // 获取Factory合约地址
      const factoryAddress = await factoryDeploymentService.getActiveFactory(chainId);
      if (!factoryAddress) {
        throw new Error(`链 ${chainId} 上没有活跃的Factory合约`);
      }

      // 获取Enterprise合约地址
      const enterpriseContract = await enterpriseDeploymentService.getEnterpriseContract(
        enterpriseId, 
        chainId
      );
      if (!enterpriseContract) {
        throw new Error(`企业 ${enterpriseId} 在链 ${chainId} 上没有部署合约`);
      }

      // 创建provider和signer
      const provider = new ethers.JsonRpcProvider(chainConfig.rpcUrl);
      const masterOperator = new ethers.Wallet(chainConfig.masterOperatorPrivateKey, provider);

      // 连接到Factory合约
      const factoryContract = new ethers.Contract(factoryAddress, FACTORY_ABI, masterOperator);

      // 获取动态Gas价格
      const gasPrice = await this.getDynamicGasPrice(chainId);

      let tx;
      if (deterministic) {
        // 先检查确定性地址是否已经部署
        logger.info(`检查确定性钱包地址是否已部署 (UID: ${uid})...`);
        const predictedAddress = await factoryContract.predictDeterministicWallet(
          enterpriseContract.collectorContract,
          uid
        );
        
        // 检查该地址是否已经有合约代码
        const code = await provider.getCode(predictedAddress);
        if (code !== '0x') {
          // 地址已经部署，直接返回
          logger.info(`确定性钱包已存在: ${predictedAddress}`);
          
          // 保存到数据库（如果还没有记录）
          await this.saveWalletToDatabase({
            uid,
            enterpriseId,
            chainId,
            address: predictedAddress,
            txHash: '' // 已存在的钱包没有新的交易哈希
          });

          return {
            address: predictedAddress,
            txHash: '', // 已存在的钱包没有新的交易哈希
            createdAt: new Date()
          };
        }

        // 地址未部署，创建新钱包
        logger.info(`调用Factory合约创建确定性钱包 (UID: ${uid})...`);
        tx = await factoryContract.createDeterministicWallet(
          enterpriseContract.collectorContract, 
          uid,
          {
            gasPrice: gasPrice,
            gasLimit: 300000 // 设置合理的Gas限制
          }
        );
      } else {
        // 使用随机地址创建钱包
        logger.info(`调用Factory合约创建随机钱包...`);
        tx = await factoryContract.createWallet(enterpriseContract.collectorContract, {
          gasPrice: gasPrice,
          gasLimit: 300000 // 设置合理的Gas限制
        });
      }

      logger.info(`钱包创建交易已发送: ${tx.hash}`);

      // 等待交易确认并获取事件
      const receipt = await tx.wait();
      
      // 解析WalletCreated事件获取钱包地址
      const walletCreatedEvent = receipt.logs.find((log: any) => {
        try {
          const parsedLog = factoryContract.interface.parseLog(log);
          return parsedLog?.name === 'WalletCreated';
        } catch {
          return false;
        }
      });

      if (!walletCreatedEvent) {
        throw new Error('未找到WalletCreated事件，钱包创建可能失败');
      }

      const parsedEvent = factoryContract.interface.parseLog(walletCreatedEvent);
      const walletAddress = parsedEvent?.args.wallet;

      if (!walletAddress) {
        throw new Error('无法从事件中获取钱包地址');
      }

      logger.info(`钱包创建成功: ${walletAddress}`);

      // 保存到数据库
      await this.saveWalletToDatabase({
        uid,
        enterpriseId,
        chainId,
        address: walletAddress,
        txHash: tx.hash
      });

      return {
        address: walletAddress,
        txHash: tx.hash,
        createdAt: new Date()
      };

    } catch (error) {
      logger.error(`钱包生成失败:`, error);
      throw error;
    }
  }

  /**
   * 预测用户的确定性钱包地址（无需部署）
   */
  async predictDeterministicWallet(
    uid: string, 
    enterpriseId: string, 
    chainId: string
  ): Promise<PredictedWallet> {
    try {
      // 获取链配置
      const chainConfig = this.chainConfigs.get(chainId);
      if (!chainConfig) {
        throw new Error(`不支持的链ID: ${chainId}`);
      }

      // 获取Factory合约地址
      const factoryAddress = await factoryDeploymentService.getActiveFactory(chainId);
      if (!factoryAddress) {
        throw new Error(`链 ${chainId} 上没有活跃的Factory合约`);
      }

      // 获取Enterprise合约地址
      const enterpriseContract = await enterpriseDeploymentService.getEnterpriseContract(
        enterpriseId, 
        chainId
      );
      if (!enterpriseContract) {
        throw new Error(`企业 ${enterpriseId} 在链 ${chainId} 上没有部署合约`);
      }

      // 创建provider（只读）
      const provider = new ethers.JsonRpcProvider(chainConfig.rpcUrl);
      const factoryContract = new ethers.Contract(factoryAddress, FACTORY_ABI, provider);

      // 预测地址
      const predictedAddress = await factoryContract.predictDeterministicWallet(
        enterpriseContract.collectorContract,
        uid
      );

      // 检查是否已部署
      const isDeployed = await factoryContract.isDeterministicWalletDeployed(
        enterpriseContract.collectorContract,
        uid
      );

      logger.info(`预测用户 ${uid} 在链 ${chainId} 上的确定性地址: ${predictedAddress} (已部署: ${isDeployed})`);

      return {
        address: predictedAddress,
        isDeployed
      };

    } catch (error) {
      logger.error(`预测确定性钱包地址失败:`, error);
      throw error;
    }
  }

  /**
   * 批量为用户生成钱包
   */
  async batchGenerateWallets(
    requests: WalletGenerationRequest[]
  ): Promise<Map<string, GeneratedWallet | Error>> {
    const results = new Map<string, GeneratedWallet | Error>();

    // 按链ID分组处理
    const requestsByChain = new Map<string, WalletGenerationRequest[]>();
    
    for (const request of requests) {
      const key = request.chainId;
      if (!requestsByChain.has(key)) {
        requestsByChain.set(key, []);
      }
      requestsByChain.get(key)!.push(request);
    }

    // 分链处理
    for (const [chainId, chainRequests] of requestsByChain) {
      try {
        await this.batchGenerateWalletsForChain(chainId, chainRequests, results);
      } catch (error) {
        logger.error(`链 ${chainId} 批量生成钱包失败:`, error);
        
        // 将该链的所有请求标记为失败
        for (const request of chainRequests) {
          const key = `${request.uid}-${request.chainId}`;
          results.set(key, error instanceof Error ? error : new Error('批量生成失败'));
        }
      }
    }

    return results;
  }

  /**
   * 为特定链批量生成钱包
   */
  private async batchGenerateWalletsForChain(
    chainId: string,
    requests: WalletGenerationRequest[],
    results: Map<string, GeneratedWallet | Error>
  ): Promise<void> {
    // 按企业分组
    const requestsByEnterprise = new Map<string, WalletGenerationRequest[]>();
    
    for (const request of requests) {
      if (!requestsByEnterprise.has(request.enterpriseId)) {
        requestsByEnterprise.set(request.enterpriseId, []);
      }
      requestsByEnterprise.get(request.enterpriseId)!.push(request);
    }

    // 为每个企业批量创建钱包
    for (const [enterpriseId, enterpriseRequests] of requestsByEnterprise) {
      try {
        await this.batchCreateWalletsForEnterprise(
          chainId, 
          enterpriseId, 
          enterpriseRequests, 
          results
        );
      } catch (error) {
        logger.error(`企业 ${enterpriseId} 批量创建钱包失败:`, error);
        
        // 标记该企业的所有请求为失败
        for (const request of enterpriseRequests) {
          const key = `${request.uid}-${request.chainId}`;
          results.set(key, error instanceof Error ? error : new Error('企业钱包创建失败'));
        }
      }
    }
  }

  /**
   * 为特定企业批量创建钱包
   */
  private async batchCreateWalletsForEnterprise(
    chainId: string,
    enterpriseId: string,
    requests: WalletGenerationRequest[],
    results: Map<string, GeneratedWallet | Error>
  ): Promise<void> {
    const chainConfig = this.chainConfigs.get(chainId);
    if (!chainConfig) {
      throw new Error(`不支持的链ID: ${chainId}`);
    }

    // 获取必要的合约地址
    const factoryAddress = await factoryDeploymentService.getActiveFactory(chainId);
    const enterpriseContract = await enterpriseDeploymentService.getEnterpriseContract(
      enterpriseId, 
      chainId
    );

    if (!factoryAddress || !enterpriseContract) {
      throw new Error('Factory或Enterprise合约未部署');
    }

    // 过滤出需要创建的钱包（排除已存在的）
    const newRequests: WalletGenerationRequest[] = [];
    
    for (const request of requests) {
      const existing = await UserWallet.findOne({
        where: {
          uid: request.uid,
          enterpriseId: request.enterpriseId,
          chainId: request.chainId,
          status: 'active'
        }
      });

      if (existing) {
        const key = `${request.uid}-${request.chainId}`;
        results.set(key, {
          address: existing.address,
          txHash: '',
          createdAt: existing.createdAt
        });
      } else {
        newRequests.push(request);
      }
    }

    if (newRequests.length === 0) {
      return; // 没有需要创建的新钱包
    }

    // 批量创建钱包
    const provider = new ethers.JsonRpcProvider(chainConfig.rpcUrl);
    const masterOperator = new ethers.Wallet(chainConfig.masterOperatorPrivateKey, provider);
    const factoryContract = new ethers.Contract(factoryAddress, FACTORY_ABI, masterOperator);

    logger.info(`批量创建 ${newRequests.length} 个钱包`);

    // 获取动态Gas价格
    const gasPrice = await this.getDynamicGasPrice(chainId);

    const tx = await factoryContract.createWallets(
      enterpriseContract.collectorContract,
      newRequests.length,
      {
        gasPrice: gasPrice,
        gasLimit: 500000 + (newRequests.length * 100000) // 基础50万 + 每个钱包10万Gas
      }
    );

    const receipt = await tx.wait();

    // 解析所有WalletCreated事件
    const walletEvents = receipt.logs
      .map((log: any) => {
        try {
          const parsedLog = factoryContract.interface.parseLog(log);
          return parsedLog?.name === 'WalletCreated' ? parsedLog : null;
        } catch {
          return null;
        }
      })
      .filter(Boolean);

    if (walletEvents.length !== newRequests.length) {
      throw new Error(`期望创建 ${newRequests.length} 个钱包，但只收到 ${walletEvents.length} 个事件`);
    }

    // 将钱包地址与请求匹配并保存
    for (let i = 0; i < newRequests.length; i++) {
      const request = newRequests[i];
      const walletAddress = walletEvents[i].args.wallet;
      const key = `${request.uid}-${request.chainId}`;

      try {
        await this.saveWalletToDatabase({
          uid: request.uid,
          enterpriseId: request.enterpriseId,
          chainId: request.chainId,
          address: walletAddress,
          txHash: tx.hash
        });

        results.set(key, {
          address: walletAddress,
          txHash: tx.hash,
          createdAt: new Date()
        });

        logger.info(`用户 ${request.uid} 钱包创建成功: ${walletAddress}`);

      } catch (error) {
        logger.error(`保存钱包 ${walletAddress} 到数据库失败:`, error);
        results.set(key, error instanceof Error ? error : new Error('保存钱包失败'));
      }
    }
  }

  /**
   * 保存钱包到数据库
   */
  private async saveWalletToDatabase(walletData: {
    uid: string;
    enterpriseId: string;
    chainId: string;
    address: string;
    txHash: string;
  }): Promise<void> {
    try {
      // 检查是否已存在相同的钱包记录
      const existingWallet = await UserWallet.findOne({
        where: {
          uid: walletData.uid,
          enterpriseId: walletData.enterpriseId,
          chainId: walletData.chainId,
          address: walletData.address
        }
      });

      if (existingWallet) {
        logger.info(`钱包记录已存在，跳过保存: ${walletData.address}`);
        return;
      }

      // 生成RSA密钥对（用于钱包签名）
      const { publicKey, privateKey } = await import('crypto').then(crypto => {
        const keyPair = crypto.generateKeyPairSync('rsa', {
          modulusLength: 2048,
          publicKeyEncoding: { type: 'spki', format: 'pem' },
          privateKeyEncoding: { type: 'pkcs8', format: 'pem' }
        });
        return keyPair;
      });

      await UserWallet.create({
        uid: walletData.uid,
        enterpriseId: walletData.enterpriseId,
        chainId: walletData.chainId,
        address: walletData.address,
        privateKey: privateKey, // 这里存储的是RSA私钥，不是钱包私钥
        publicKey: publicKey,
        status: 'active',
        balance: '0'
      });

      logger.info(`钱包 ${walletData.address} 已保存到数据库`);

    } catch (error) {
      logger.error('保存钱包到数据库失败:', error);
      throw error;
    }
  }

  /**
   * 获取用户钱包地址
   */
  async getUserWallet(uid: string, enterpriseId: string, chainId: string): Promise<string | null> {
    try {
      const wallet = await UserWallet.findOne({
        where: {
          uid,
          enterpriseId,
          chainId,
          status: 'active'
        }
      });

      return wallet?.address || null;
    } catch (error) {
      logger.error('获取用户钱包失败:', error);
      return null;
    }
  }

  /**
   * 获取企业在指定链上的所有用户钱包
   */
  async getEnterpriseWallets(enterpriseId: string, chainId: string): Promise<UserWallet[]> {
    try {
      return await UserWallet.findAll({
        where: {
          enterpriseId,
          chainId,
          status: 'active'
        },
        order: [['createdAt', 'DESC']]
      });
    } catch (error) {
      logger.error('获取企业钱包列表失败:', error);
      return [];
    }
  }
}

export const walletGenerationService = new WalletGenerationService();
