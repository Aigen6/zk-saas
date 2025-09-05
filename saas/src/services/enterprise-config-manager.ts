/**
 * 企业配置管理器
 * 负责管理企业的归集和转账配置
 * 使用现有的数据库结构（secure_address_configs表）
 */

import { logger } from '../utils/logger';
import { sequelize } from '../models/index';
import { EnterpriseContract } from '../models/contracts';

export interface EnterpriseInfo {
  id: string;
  name: string;
  status: 'active' | 'inactive' | 'suspended';
  createdAt: Date;
  updatedAt: Date;
}

export interface EnterpriseCollectionConfig {
  collectionEnabled: boolean;
  minCollectionThreshold: { [tokenSymbol: string]: string };
  gasLimitMultiplier: number;
  maxGasPrice: string;
  blacklistedTokens: string[];
  whitelistedChains: number[];
  collectionPriority: 'balance_desc' | 'balance_asc' | 'gas_optimal';
  scheduleEnabled: boolean;
  customSchedule?: string; // cron表达式
}

export interface EnterpriseTransferConfig {
  enabled: boolean;
  recipientAddress: string;
  transferThreshold: { [tokenSymbol: string]: string };
  transferSchedule: string; // cron表达式
  zkPayEnabled: boolean;
  zkPayConfig?: {
    privateKey: string;
    apiEndpoint: string;
    retryAttempts: number;
    retryDelay: number;
  };
  autoTransferEnabled: boolean;
  transferPriority: 'amount_desc' | 'amount_asc' | 'time_asc';
}

export interface EnterpriseContractInfo {
  enterpriseId: string;
  chainId: number;
  contractAddress: string;
  deploymentTxHash: string;
  deployedAt: Date;
  status: 'active' | 'inactive';
}

export class EnterpriseConfigManager {
  private enterpriseConfigs: Map<string, EnterpriseCollectionConfig> = new Map();
  private transferConfigs: Map<string, EnterpriseTransferConfig> = new Map();
  private contractAddresses: Map<string, Map<number, string>> = new Map();

  constructor() {
    this.loadConfigurationsFromDatabase();
  }

  /**
   * 从数据库加载配置
   */
  private async loadConfigurationsFromDatabase(): Promise<void> {
    try {
      logger.info('📋 加载企业配置...');
      
      // TODO: 实现从数据库加载配置
      // const configs = await this.databaseService.getEnterpriseConfigs();
      // const transferConfigs = await this.databaseService.getTransferConfigs();
      // const contractInfos = await this.databaseService.getContractInfos();
      
      logger.info('✅ 企业配置加载完成');
    } catch (error) {
      logger.error('❌ 加载企业配置失败:', error);
    }
  }

  /**
   * 获取所有活跃企业
   */
  public async getActiveEnterprises(): Promise<EnterpriseInfo[]> {
    try {
      logger.info('🔍 查询活跃企业列表');
      
      // 从企业合约表查询活跃企业
      const activeContracts = await EnterpriseContract.findAll({
        where: {
          status: 'active'
        },
        attributes: ['enterpriseId'],
        group: ['enterpriseId']
      });
      
      // 转换为企业信息格式
      const enterprises: EnterpriseInfo[] = activeContracts.map(contract => ({
        id: contract.enterpriseId,
        name: `Enterprise ${contract.enterpriseId.substring(0, 8)}`, // 临时名称
        status: 'active' as const,
        createdAt: contract.createdAt || new Date(),
        updatedAt: contract.updatedAt || new Date()
      }));
      
      logger.info(`📊 找到 ${enterprises.length} 个活跃企业`);
      return enterprises;
      
    } catch (error) {
      logger.error('查询活跃企业失败:', error);
      return [];
    }
  }

  /**
   * 获取需要转账的企业
   */
  public async getEnterprisesWithTransferConfig(): Promise<EnterpriseInfo[]> {
    try {
      logger.info('🔍 查询启用转账功能的企业');
      
      // 从secure_address_configs表查询配置了collection地址的企业
      // 这些企业可能需要进行资产转账
      const query = `
        SELECT DISTINCT sac.enterprise_id, ec.created_at, ec.updated_at
        FROM secure_address_configs sac
        INNER JOIN enterprise_contracts ec ON sac.enterprise_id = ec.enterprise_id
        WHERE sac.address_type = 'collection' 
          AND sac.status = 'active'
          AND sac.signature_verified = true
          AND ec.status = 'active'
        ORDER BY ec.created_at DESC
      `;
      
      const results = await sequelize.query(query, {
        type: sequelize.QueryTypes.SELECT
      }) as any[];
      
      const enterprises: EnterpriseInfo[] = results.map(row => ({
        id: row.enterprise_id,
        name: `Enterprise ${row.enterprise_id.substring(0, 8)}`,
        status: 'active' as const,
        createdAt: new Date(row.created_at),
        updatedAt: new Date(row.updated_at)
      }));
      
      logger.info(`📊 找到 ${enterprises.length} 个配置了转账功能的企业`);
      return enterprises;
      
    } catch (error) {
      logger.error('查询转账企业失败:', error);
      return [];
    }
  }

  /**
   * 获取企业归集配置
   */
  public async getEnterpriseConfig(enterpriseId: string): Promise<EnterpriseCollectionConfig> {
    // 先从缓存获取
    let config = this.enterpriseConfigs.get(enterpriseId);
    
    if (!config) {
      // 从数据库加载
      config = await this.loadEnterpriseConfigFromDatabase(enterpriseId);
      if (config) {
        this.enterpriseConfigs.set(enterpriseId, config);
      }
    }

    // 返回默认配置或加载的配置
    return config || this.getDefaultCollectionConfig();
  }

  /**
   * 获取企业转账配置
   */
  public async getEnterpriseTransferConfig(enterpriseId: string): Promise<EnterpriseTransferConfig> {
    // 先从缓存获取
    let config = this.transferConfigs.get(enterpriseId);
    
    if (!config) {
      // 从数据库加载
      config = await this.loadTransferConfigFromDatabase(enterpriseId);
      if (config) {
        this.transferConfigs.set(enterpriseId, config);
      }
    }

    // 返回默认配置或加载的配置
    return config || this.getDefaultTransferConfig();
  }

  /**
   * 从数据库加载企业归集配置
   */
  private async loadEnterpriseConfigFromDatabase(enterpriseId: string): Promise<EnterpriseCollectionConfig | null> {
    try {
      // TODO: 从数据库查询企业归集配置
      logger.info(`📋 从数据库加载企业 ${enterpriseId} 的归集配置`);
      
      /*
      const query = `
        SELECT * FROM enterprise_collection_configs 
        WHERE enterprise_id = $1
      `;
      
      const result = await this.databaseService.queryOne(query, [enterpriseId]);
      if (!result) {
        return null;
      }

      return {
        collectionEnabled: result.collection_enabled,
        minCollectionThreshold: JSON.parse(result.min_collection_threshold || '{}'),
        gasLimitMultiplier: result.gas_limit_multiplier || 1.5,
        maxGasPrice: result.max_gas_price || '50',
        blacklistedTokens: JSON.parse(result.blacklisted_tokens || '[]'),
        whitelistedChains: JSON.parse(result.whitelisted_chains || '[56, 137, 1]'),
        collectionPriority: result.collection_priority || 'balance_desc',
        scheduleEnabled: result.schedule_enabled,
        customSchedule: result.custom_schedule
      };
      */
      
      return null;
    } catch (error) {
      logger.error(`加载企业 ${enterpriseId} 归集配置失败:`, error);
      return null;
    }
  }

  /**
   * 从数据库加载企业转账配置
   */
  private async loadTransferConfigFromDatabase(enterpriseId: string): Promise<EnterpriseTransferConfig | null> {
    try {
      // TODO: 从数据库查询企业转账配置
      logger.info(`📋 从数据库加载企业 ${enterpriseId} 的转账配置`);
      
      /*
      const query = `
        SELECT * FROM enterprise_transfer_configs 
        WHERE enterprise_id = $1
      `;
      
      const result = await this.databaseService.queryOne(query, [enterpriseId]);
      if (!result) {
        return null;
      }

      return {
        enabled: result.enabled,
        recipientAddress: result.recipient_address,
        transferThreshold: JSON.parse(result.transfer_threshold || '{}'),
        transferSchedule: result.transfer_schedule || '0 0 * * *',
        zkPayEnabled: result.zkpay_enabled,
        zkPayConfig: result.zkpay_config ? JSON.parse(result.zkpay_config) : undefined,
        autoTransferEnabled: result.auto_transfer_enabled,
        transferPriority: result.transfer_priority || 'amount_desc'
      };
      */
      
      return null;
    } catch (error) {
      logger.error(`加载企业 ${enterpriseId} 转账配置失败:`, error);
      return null;
    }
  }

  /**
   * 获取默认归集配置
   */
  private getDefaultCollectionConfig(): EnterpriseCollectionConfig {
    return {
      collectionEnabled: true,
      minCollectionThreshold: {
        'USDT': '10',
        'USDC': '10',
        'BNB': '0.01',
        'ETH': '0.005',
        'MATIC': '10'
      },
      gasLimitMultiplier: 1.5,
      maxGasPrice: '50', // 50 gwei
      blacklistedTokens: [],
      whitelistedChains: [1, 56, 137], // Ethereum, BSC, Polygon
      collectionPriority: 'balance_desc',
      scheduleEnabled: true
    };
  }

  /**
   * 获取默认转账配置
   */
  private getDefaultTransferConfig(): EnterpriseTransferConfig {
    return {
      enabled: false,
      recipientAddress: '',
      transferThreshold: {
        'USDT': '100',
        'USDC': '100',
        'BNB': '0.1',
        'ETH': '0.05',
        'MATIC': '100'
      },
      transferSchedule: '0 2 * * *', // 每天凌晨2点
      zkPayEnabled: false,
      autoTransferEnabled: false,
      transferPriority: 'amount_desc'
    };
  }

  /**
   * 更新企业归集配置
   */
  public async updateEnterpriseConfig(
    enterpriseId: string, 
    config: Partial<EnterpriseCollectionConfig>
  ): Promise<boolean> {
    try {
      logger.info(`📝 更新企业 ${enterpriseId} 的归集配置`);
      
      // 获取当前配置
      const currentConfig = await this.getEnterpriseConfig(enterpriseId);
      const newConfig = { ...currentConfig, ...config };
      
      // TODO: 保存到数据库
      /*
      const query = `
        INSERT INTO enterprise_collection_configs (
          enterprise_id, collection_enabled, min_collection_threshold,
          gas_limit_multiplier, max_gas_price, blacklisted_tokens,
          whitelisted_chains, collection_priority, schedule_enabled,
          custom_schedule, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW())
        ON CONFLICT (enterprise_id) 
        DO UPDATE SET
          collection_enabled = EXCLUDED.collection_enabled,
          min_collection_threshold = EXCLUDED.min_collection_threshold,
          gas_limit_multiplier = EXCLUDED.gas_limit_multiplier,
          max_gas_price = EXCLUDED.max_gas_price,
          blacklisted_tokens = EXCLUDED.blacklisted_tokens,
          whitelisted_chains = EXCLUDED.whitelisted_chains,
          collection_priority = EXCLUDED.collection_priority,
          schedule_enabled = EXCLUDED.schedule_enabled,
          custom_schedule = EXCLUDED.custom_schedule,
          updated_at = NOW()
      `;
      
      await this.databaseService.execute(query, [
        enterpriseId,
        newConfig.collectionEnabled,
        JSON.stringify(newConfig.minCollectionThreshold),
        newConfig.gasLimitMultiplier,
        newConfig.maxGasPrice,
        JSON.stringify(newConfig.blacklistedTokens),
        JSON.stringify(newConfig.whitelistedChains),
        newConfig.collectionPriority,
        newConfig.scheduleEnabled,
        newConfig.customSchedule
      ]);
      */
      
      // 更新缓存
      this.enterpriseConfigs.set(enterpriseId, newConfig);
      
      logger.info(`✅ 企业 ${enterpriseId} 归集配置更新成功`);
      return true;
    } catch (error) {
      logger.error(`更新企业 ${enterpriseId} 归集配置失败:`, error);
      return false;
    }
  }

  /**
   * 更新企业转账配置
   */
  public async updateEnterpriseTransferConfig(
    enterpriseId: string, 
    config: Partial<EnterpriseTransferConfig>
  ): Promise<boolean> {
    try {
      logger.info(`📝 更新企业 ${enterpriseId} 的转账配置`);
      
      // 获取当前配置
      const currentConfig = await this.getEnterpriseTransferConfig(enterpriseId);
      const newConfig = { ...currentConfig, ...config };
      
      // TODO: 保存到数据库
      /*
      const query = `
        INSERT INTO enterprise_transfer_configs (
          enterprise_id, enabled, recipient_address, transfer_threshold,
          transfer_schedule, zkpay_enabled, zkpay_config,
          auto_transfer_enabled, transfer_priority, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
        ON CONFLICT (enterprise_id) 
        DO UPDATE SET
          enabled = EXCLUDED.enabled,
          recipient_address = EXCLUDED.recipient_address,
          transfer_threshold = EXCLUDED.transfer_threshold,
          transfer_schedule = EXCLUDED.transfer_schedule,
          zkpay_enabled = EXCLUDED.zkpay_enabled,
          zkpay_config = EXCLUDED.zkpay_config,
          auto_transfer_enabled = EXCLUDED.auto_transfer_enabled,
          transfer_priority = EXCLUDED.transfer_priority,
          updated_at = NOW()
      `;
      
      await this.databaseService.execute(query, [
        enterpriseId,
        newConfig.enabled,
        newConfig.recipientAddress,
        JSON.stringify(newConfig.transferThreshold),
        newConfig.transferSchedule,
        newConfig.zkPayEnabled,
        JSON.stringify(newConfig.zkPayConfig),
        newConfig.autoTransferEnabled,
        newConfig.transferPriority
      ]);
      */
      
      // 更新缓存
      this.transferConfigs.set(enterpriseId, newConfig);
      
      logger.info(`✅ 企业 ${enterpriseId} 转账配置更新成功`);
      return true;
    } catch (error) {
      logger.error(`更新企业 ${enterpriseId} 转账配置失败:`, error);
      return false;
    }
  }

  /**
   * 获取企业在指定链上的合约地址
   */
  public async getEnterpriseContractAddress(enterpriseId: string, chainId: number): Promise<string | null> {
    // 先从缓存获取
    const enterpriseContracts = this.contractAddresses.get(enterpriseId);
    if (enterpriseContracts?.has(chainId)) {
      return enterpriseContracts.get(chainId) || null;
    }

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
      
      if (contract) {
        // 更新缓存
        if (!this.contractAddresses.has(enterpriseId)) {
          this.contractAddresses.set(enterpriseId, new Map());
        }
        this.contractAddresses.get(enterpriseId)!.set(chainId, contract.collectorContract);
        
        logger.info(`✅ 找到企业合约地址: ${contract.collectorContract}`);
        return contract.collectorContract;
      }
      
      logger.warn(`未找到企业 ${enterpriseId} 在链 ${chainId} 上的活跃合约`);
      return null;
    } catch (error) {
      logger.error(`查询企业合约地址失败:`, error);
      return null;
    }
  }

  /**
   * 设置企业合约地址
   */
  public async setEnterpriseContractAddress(
    enterpriseId: string, 
    chainId: number, 
    contractAddress: string,
    deploymentTxHash: string
  ): Promise<boolean> {
    try {
      logger.info(`📝 设置企业 ${enterpriseId} 在链 ${chainId} 上的合约地址: ${contractAddress}`);
      
      // TODO: 保存到数据库
      /*
      const query = `
        INSERT INTO enterprise_contracts (
          enterprise_id, chain_id, contract_address, deployment_tx_hash, deployed_at, status
        ) VALUES ($1, $2, $3, $4, NOW(), 'active')
        ON CONFLICT (enterprise_id, chain_id)
        DO UPDATE SET
          contract_address = EXCLUDED.contract_address,
          deployment_tx_hash = EXCLUDED.deployment_tx_hash,
          deployed_at = NOW(),
          status = 'active'
      `;
      
      await this.databaseService.execute(query, [
        enterpriseId, chainId, contractAddress, deploymentTxHash
      ]);
      */
      
      // 更新缓存
      if (!this.contractAddresses.has(enterpriseId)) {
        this.contractAddresses.set(enterpriseId, new Map());
      }
      this.contractAddresses.get(enterpriseId)!.set(chainId, contractAddress);
      
      logger.info(`✅ 企业合约地址设置成功`);
      return true;
    } catch (error) {
      logger.error(`设置企业合约地址失败:`, error);
      return false;
    }
  }

  /**
   * 清除配置缓存
   */
  public clearCache(enterpriseId?: string): void {
    if (enterpriseId) {
      this.enterpriseConfigs.delete(enterpriseId);
      this.transferConfigs.delete(enterpriseId);
      this.contractAddresses.delete(enterpriseId);
      logger.info(`🧹 已清除企业 ${enterpriseId} 的配置缓存`);
    } else {
      this.enterpriseConfigs.clear();
      this.transferConfigs.clear();
      this.contractAddresses.clear();
      logger.info('🧹 已清除所有配置缓存');
    }
  }
}
