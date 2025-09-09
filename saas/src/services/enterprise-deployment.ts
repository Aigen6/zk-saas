/**
 * 企业合约部署服务
 * 在企业创建时自动部署Enterprise收集合约
 */
import { ethers } from 'ethers';
import { createLogger } from '../utils/logger';
import { CryptoUtils } from '../utils/crypto';
import { EnterpriseContract } from '../models/contracts';
import { factoryDeploymentService } from './factory-deployment';
import config from '../config';
import { abiLoader } from '../config/abi-config';

const logger = createLogger('EnterpriseDeployment');

// Enterprise合约ABI - 从文件加载
const ENTERPRISE_ABI = abiLoader.loadABI('EnterpriseCollector');

export interface EnterpriseDeploymentConfig {
  enterpriseId: string;
  chainId: string;
  operatorAddress?: string; // 如果不提供，会自动生成
  treasuryAddress?: string; // 企业资金池地址
}

export class EnterpriseDeploymentService {
  private chainConfigs: Map<string, any> = new Map();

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
   * 为企业部署收集合约
   */
  async deployEnterpriseContract(config: EnterpriseDeploymentConfig): Promise<{
    contractAddress: string;
    operatorAddress: string;
    operatorPrivateKey: string; // 加密后的私钥
    deploymentTxHash: string;
    deployedAt: Date;
  }> {
    const chainConfig = this.chainConfigs.get(config.chainId);
    if (!chainConfig) {
      throw new Error(`不支持的链ID: ${config.chainId}`);
    }

    // 检查Factory合约是否存在
    const factoryAddress = await factoryDeploymentService.getActiveFactory(config.chainId);
    if (!factoryAddress) {
      throw new Error(`链 ${config.chainId} 上没有活跃的Factory合约，请先部署Factory`);
    }

    logger.info(`开始为企业 ${config.enterpriseId} 在链 ${config.chainId} 上部署收集合约`);

    try {
      // 创建provider和signer
      const provider = new ethers.JsonRpcProvider(chainConfig.rpcUrl);
      const deployer = new ethers.Wallet(chainConfig.deployerPrivateKey, provider);

      // 生成或使用提供的操作员地址
      let operatorAddress = config.operatorAddress;
      let operatorPrivateKey = '';

      if (!operatorAddress) {
        // 生成新的操作员钱包
        const operatorWallet = ethers.Wallet.createRandom();
        operatorAddress = operatorWallet.address;
        operatorPrivateKey = operatorWallet.privateKey;
        logger.info(`为企业生成新的操作员地址: ${operatorAddress}`);
      } else {
        // 如果提供了地址但没有私钥，需要外部提供私钥
        logger.info(`使用提供的操作员地址: ${operatorAddress}`);
      }

      // 获取Enterprise合约字节码
      const enterpriseBytecode = await this.getEnterpriseBytecode();

      // 创建合约工厂
      const contractFactory = new ethers.ContractFactory(
        ENTERPRISE_ABI,
        enterpriseBytecode,
        deployer
      );

      // 构造函数参数
      const enterpriseIdBytes32 = ethers.keccak256(ethers.toUtf8Bytes(config.enterpriseId));
      const constructorArgs = [
        enterpriseIdBytes32,
        factoryAddress,
        operatorAddress
      ];

      // 获取当前链上Gas价格
      const feeData = await provider.getFeeData();
      logger.info(`链上Gas价格: ${feeData.gasPrice ? ethers.formatUnits(feeData.gasPrice, 'gwei') : 'N/A'} Gwei`);

      // 部署合约 - 使用链上Gas价格而不是硬编码
      const deployTx = await contractFactory.deploy(...constructorArgs, {
        gasPrice: feeData.gasPrice || undefined, // 使用链上实际Gas价格
        gasLimit: 3000000 // 降低Gas限制到3M，足够部署Enterprise合约
      });

      logger.info(`Enterprise合约部署交易已发送: ${deployTx.deploymentTransaction()?.hash}`);

      // 等待部署确认
      const enterpriseContract = await deployTx.waitForDeployment();
      const contractAddress = await enterpriseContract.getAddress();
      const deploymentTxHash = deployTx.deploymentTransaction()?.hash || '';

      logger.info(`Enterprise合约部署成功: ${contractAddress}`);

      // 加密操作员私钥
      const encryptedPrivateKey = operatorPrivateKey ? 
        CryptoUtils.encryptSensitiveData(operatorPrivateKey, process.env.ENCRYPTION_KEY || 'default-key') : '';

      // 保存到数据库
      await this.saveEnterpriseDeployment({
        enterpriseId: config.enterpriseId,
        chainId: config.chainId,
        walletFactory: factoryAddress,
        collectorContract: contractAddress,
        treasuryContract: config.treasuryAddress || contractAddress, // 默认使用收集合约地址
        operatorAddress,
        operatorPrivateKey: encryptedPrivateKey,
        deploymentTxHash
      });

      return {
        contractAddress,
        operatorAddress,
        operatorPrivateKey: encryptedPrivateKey,
        deploymentTxHash,
        deployedAt: new Date()
      };

    } catch (error) {
      logger.error(`Enterprise合约部署失败:`, error);
      throw error;
    }
  }

  /**
   * 为企业在多条链上部署合约
   */
  async deployEnterpriseToMultipleChains(
    enterpriseId: string,
    chainIds: string[],
    operatorAddress?: string
  ): Promise<Map<string, any>> {
    const results = new Map();

    for (const chainId of chainIds) {
      try {
        logger.info(`开始在链 ${chainId} 上为企业 ${enterpriseId} 部署合约`);
        
        const result = await this.deployEnterpriseContract({
          enterpriseId,
          chainId,
          operatorAddress
        });
        
        results.set(chainId, { success: true, ...result });
        logger.info(`企业 ${enterpriseId} 在链 ${chainId} 上部署成功`);
        
      } catch (error) {
        logger.error(`企业 ${enterpriseId} 在链 ${chainId} 上部署失败:`, error);
        results.set(chainId, { 
          success: false, 
          error: error instanceof Error ? error.message : '未知错误' 
        });
      }
    }

    return results;
  }

  /**
   * 获取Enterprise合约字节码
   */
  private async getEnterpriseBytecode(): Promise<string> {
    try {
      const fs = require('fs');
      const path = require('path');
      
      // 合约编译结果路径
      const contractPath = path.join(__dirname, '../../../contracts/artifacts/contracts/EnterpriseCollector.sol/EnterpriseCollector.json');
      
      if (!fs.existsSync(contractPath)) {
        throw new Error(`合约编译结果不存在: ${contractPath}`);
      }
      
      const contractJson = JSON.parse(fs.readFileSync(contractPath, 'utf8'));
      
      if (!contractJson.bytecode) {
        throw new Error('合约字节码不存在于编译结果中');
      }
      
      return contractJson.bytecode;
    } catch (error) {
      logger.error('读取Enterprise合约字节码失败:', error);
      throw new Error(`无法读取Enterprise合约字节码: ${error instanceof Error ? error.message : '未知错误'}`);
    }
  }

  /**
   * 保存Enterprise部署信息到数据库
   */
  private async saveEnterpriseDeployment(deploymentData: {
    enterpriseId: string;
    chainId: string;
    walletFactory: string;
    collectorContract: string;
    treasuryContract: string;
    operatorAddress: string;
    operatorPrivateKey: string;
    deploymentTxHash: string;
  }): Promise<void> {
    try {
      await EnterpriseContract.create({
        enterpriseId: deploymentData.enterpriseId,
        chainId: deploymentData.chainId,
        walletFactory: deploymentData.walletFactory,
        collectorContract: deploymentData.collectorContract,
        treasuryContract: deploymentData.treasuryContract,
        operatorAddress: deploymentData.operatorAddress,
        operatorPrivateKey: deploymentData.operatorPrivateKey,
        deployedAt: new Date(),
        status: 'active'
      });

      logger.info(`Enterprise部署信息已保存到数据库`);

    } catch (error) {
      logger.error('保存Enterprise部署信息失败:', error);
      throw error;
    }
  }

  /**
   * 获取企业在指定链上的合约地址
   */
  async getEnterpriseContract(enterpriseId: string, chainId: string): Promise<EnterpriseContract | null> {
    try {
      return await EnterpriseContract.findOne({
        where: {
          enterpriseId,
          chainId,
          status: 'active'
        }
      });
    } catch (error) {
      logger.error(`获取企业合约失败:`, error);
      return null;
    }
  }

  /**
   * 验证Enterprise合约状态
   */
  async verifyEnterpriseContract(enterpriseId: string, chainId: string): Promise<{
    isValid: boolean;
    contractAddress?: string;
    enterpriseOperator?: string;
    factoryAddress?: string;
    totalCollections?: number;
    error?: string;
  }> {
    try {
      const contractRecord = await this.getEnterpriseContract(enterpriseId, chainId);
      if (!contractRecord) {
        return { isValid: false, error: 'Enterprise合约未部署' };
      }

      const chainConfig = this.chainConfigs.get(chainId);
      if (!chainConfig) {
        return { isValid: false, error: '不支持的链ID' };
      }

      // 连接到Enterprise合约
      const provider = new ethers.JsonRpcProvider(chainConfig.rpcUrl);
      const enterpriseContract = new ethers.Contract(
        contractRecord.collectorContract, 
        ENTERPRISE_ABI, 
        provider
      );

      // 获取合约状态
      const enterpriseOperator = await enterpriseContract.enterpriseOperator();
      const factoryAddress = await enterpriseContract.walletFactory();
      const stats = await enterpriseContract.getEnterpriseStats();

      logger.info(`Enterprise合约验证成功: ${contractRecord.collectorContract}`);

      return {
        isValid: true,
        contractAddress: contractRecord.collectorContract,
        enterpriseOperator,
        factoryAddress,
        totalCollections: Number(stats.totalCollectionsCount)
      };

    } catch (error) {
      logger.error(`Enterprise合约验证失败:`, error);
      return { 
        isValid: false, 
        error: error instanceof Error ? error.message : '验证失败' 
      };
    }
  }

  /**
   * 获取企业在所有链上的合约状态
   */
  async getEnterpriseAllChainsStatus(enterpriseId: string): Promise<Map<string, any>> {
    const statusMap = new Map();

    for (const [chainId, chainConfig] of this.chainConfigs) {
      try {
        const status = await this.verifyEnterpriseContract(enterpriseId, chainId);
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
   * 更新企业操作员地址
   */
  async updateEnterpriseOperator(
    enterpriseId: string, 
    chainId: string, 
    newOperatorAddress: string
  ): Promise<void> {
    const contractRecord = await this.getEnterpriseContract(enterpriseId, chainId);
    if (!contractRecord) {
      throw new Error('Enterprise合约未部署');
    }

    const chainConfig = this.chainConfigs.get(chainId);
    if (!chainConfig) {
      throw new Error(`不支持的链ID: ${chainId}`);
    }

    try {
      // 使用当前操作员私钥签名
      const operatorPrivateKey = CryptoUtils.decryptSensitiveData(
        contractRecord.operatorPrivateKey, 
        process.env.ENCRYPTION_KEY || 'default-key'
      );

      const provider = new ethers.JsonRpcProvider(chainConfig.rpcUrl);
      const operatorSigner = new ethers.Wallet(operatorPrivateKey, provider);
      const enterpriseContract = new ethers.Contract(
        contractRecord.collectorContract,
        ENTERPRISE_ABI,
        operatorSigner
      );

      const tx = await enterpriseContract.updateEnterpriseOperator(newOperatorAddress);
      await tx.wait();

      // 更新数据库记录
      await contractRecord.update({
        operatorAddress: newOperatorAddress
      });

      logger.info(`企业操作员已更新: ${newOperatorAddress}`);

    } catch (error) {
      logger.error(`更新企业操作员失败:`, error);
      throw error;
    }
  }
}

export const enterpriseDeploymentService = new EnterpriseDeploymentService();
