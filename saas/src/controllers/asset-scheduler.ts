/**
 * 资产归集定时任务控制器
 * 提供定时任务的管理API接口
 */

import { Request, Response } from 'express';
import { logger } from '../utils/logger';
import { AssetCollectionScheduler, CollectionScheduleConfig } from '../services/asset-collection-scheduler';
import { AssetCollectionManager } from '../services/asset-collection-manager';
import { EnterpriseConfigManager } from '../services/enterprise-config-manager';
import { ZKPayTransferManager } from '../services/zkpay-transfer-manager';
import { AuditLogger } from '../services/audit-logger';
import { ChainConfig } from '../utils/chain-config';
import { TokenUtils } from '../utils/token-utils';
import { BlockchainMonitor } from '../services/blockchain-monitor';
import { SecureTransfer } from '../services/secure-transfer';
import { WalletGeneration } from '../services/wallet-generation';

export class AssetSchedulerController {
  private scheduler?: AssetCollectionScheduler;
  private collectionManager: AssetCollectionManager;
  private configManager: EnterpriseConfigManager;
  private transferManager: ZKPayTransferManager;
  private auditLogger: AuditLogger;

  constructor() {
    // 初始化依赖服务
    const chainConfig = new ChainConfig();
    const tokenUtils = new TokenUtils();
    const blockchainMonitor = new BlockchainMonitor();
    const secureTransfer = new SecureTransfer();
    const walletGeneration = new WalletGeneration();
    
    this.collectionManager = new AssetCollectionManager(
      chainConfig, 
      tokenUtils, 
      blockchainMonitor,
      secureTransfer,
      walletGeneration
    );
    this.configManager = new EnterpriseConfigManager();
    this.transferManager = new ZKPayTransferManager();
    this.auditLogger = new AuditLogger();
  }

  /**
   * 启动定时任务调度器
   */
  public async startScheduler(req: Request, res: Response): Promise<void> {
    try {
      logger.info('🚀 API请求: 启动资产归集定时任务调度器');

      if (this.scheduler) {
        res.status(400).json({
          success: false,
          message: '定时任务调度器已在运行中'
        });
        return;
      }

      // 获取配置参数
      const config: CollectionScheduleConfig = {
        collectionInterval: req.body.collectionInterval || '0 */30 * * * *', // 每30分钟
        transferInterval: req.body.transferInterval || '0 0 */2 * * *',      // 每2小时
        minCollectionAmount: req.body.minCollectionAmount || '10',           // 最小10 USDT
        maxConcurrentTasks: req.body.maxConcurrentTasks || 5,               // 最多5个并发任务
        retryAttempts: req.body.retryAttempts || 3,                         // 重试3次
        retryDelay: req.body.retryDelay || 60000                           // 重试延迟1分钟
      };

      // 创建并启动调度器
      this.scheduler = new AssetCollectionScheduler(
        this.collectionManager,
        this.configManager,
        this.transferManager,
        this.auditLogger,
        config
      );

      this.scheduler.start();

      // 记录审计日志
      await this.auditLogger.logSystemEvent('scheduler_started', {
        config,
        timestamp: new Date(),
        operator: req.user?.address || 'system'
      });

      res.json({
        success: true,
        message: '定时任务调度器启动成功',
        config,
        stats: this.scheduler.getTaskStats()
      });

    } catch (error) {
      logger.error('启动定时任务调度器失败:', error);
      res.status(500).json({
        success: false,
        message: '启动定时任务调度器失败',
        error: error instanceof Error ? error.message : String(error)
      });
    }
  }

  /**
   * 停止定时任务调度器
   */
  public async stopScheduler(req: Request, res: Response): Promise<void> {
    try {
      logger.info('🛑 API请求: 停止资产归集定时任务调度器');

      if (!this.scheduler) {
        res.status(400).json({
          success: false,
          message: '定时任务调度器未在运行'
        });
        return;
      }

      this.scheduler.stop();
      this.scheduler = undefined;

      // 记录审计日志
      await this.auditLogger.logSystemEvent('scheduler_stopped', {
        timestamp: new Date(),
        operator: req.user?.address || 'system'
      });

      res.json({
        success: true,
        message: '定时任务调度器已停止'
      });

    } catch (error) {
      logger.error('停止定时任务调度器失败:', error);
      res.status(500).json({
        success: false,
        message: '停止定时任务调度器失败',
        error: error instanceof Error ? error.message : String(error)
      });
    }
  }

  /**
   * 获取调度器状态
   */
  public async getSchedulerStatus(req: Request, res: Response): Promise<void> {
    try {
      const isRunning = !!this.scheduler;
      const stats = this.scheduler?.getTaskStats();
      const runningTasks = this.scheduler?.getRunningTasks() || [];
      const transferStats = this.transferManager.getTransferStats();

      res.json({
        success: true,
        data: {
          isRunning,
          stats,
          runningTasks: runningTasks.length,
          runningTaskDetails: runningTasks,
          transferStats,
          activeTransactions: this.transferManager.getActiveTransactions()
        }
      });

    } catch (error) {
      logger.error('获取调度器状态失败:', error);
      res.status(500).json({
        success: false,
        message: '获取调度器状态失败',
        error: error instanceof Error ? error.message : String(error)
      });
    }
  }

  /**
   * 手动执行资产归集
   */
  public async executeManualCollection(req: Request, res: Response): Promise<void> {
    try {
      const { enterpriseId } = req.params;
      const { minAmount, chainIds } = req.body;

      logger.info(`🔄 API请求: 手动执行企业 ${enterpriseId} 的资产归集`);

      // 获取企业配置
      const config = await this.configManager.getEnterpriseConfig(enterpriseId);
      
      // 如果指定了链ID，覆盖配置
      if (chainIds && Array.isArray(chainIds)) {
        config.whitelistedChains = chainIds;
      }

      // 执行资产归集
      const result = await this.collectionManager.collectEnterpriseAssets(
        enterpriseId,
        minAmount || '10',
        config
      );

      // 记录审计日志
      await this.auditLogger.logEnterpriseEvent(enterpriseId, 'manual_collection', {
        result,
        operator: req.user?.address || 'system',
        timestamp: new Date()
      });

      res.json({
        success: true,
        message: '手动资产归集执行完成',
        data: result
      });

    } catch (error) {
      logger.error('手动执行资产归集失败:', error);
      res.status(500).json({
        success: false,
        message: '手动执行资产归集失败',
        error: error instanceof Error ? error.message : String(error)
      });
    }
  }

  /**
   * 手动执行ZKPay转账
   */
  public async executeManualTransfer(req: Request, res: Response): Promise<void> {
    try {
      const { enterpriseId } = req.params;
      
      logger.info(`💸 API请求: 手动执行企业 ${enterpriseId} 的ZKPay转账`);

      // 获取企业转账配置
      const config = await this.configManager.getEnterpriseTransferConfig(enterpriseId);
      
      if (!config.enabled || !config.zkPayEnabled) {
        res.status(400).json({
          success: false,
          message: '企业未启用ZKPay转账功能'
        });
        return;
      }

      // 执行ZKPay转账
      const result = await this.transferManager.executeEnterpriseTransfer(enterpriseId, config);

      // 记录审计日志
      await this.auditLogger.logEnterpriseEvent(enterpriseId, 'manual_transfer', {
        result,
        operator: req.user?.address || 'system',
        timestamp: new Date()
      });

      res.json({
        success: true,
        message: '手动ZKPay转账执行完成',
        data: result
      });

    } catch (error) {
      logger.error('手动执行ZKPay转账失败:', error);
      res.status(500).json({
        success: false,
        message: '手动执行ZKPay转账失败',
        error: error instanceof Error ? error.message : String(error)
      });
    }
  }

  /**
   * 获取企业归集配置
   */
  public async getEnterpriseConfig(req: Request, res: Response): Promise<void> {
    try {
      const { enterpriseId } = req.params;
      
      const collectionConfig = await this.configManager.getEnterpriseConfig(enterpriseId);
      const transferConfig = await this.configManager.getEnterpriseTransferConfig(enterpriseId);

      res.json({
        success: true,
        data: {
          enterpriseId,
          collectionConfig,
          transferConfig
        }
      });

    } catch (error) {
      logger.error('获取企业配置失败:', error);
      res.status(500).json({
        success: false,
        message: '获取企业配置失败',
        error: error instanceof Error ? error.message : String(error)
      });
    }
  }

  /**
   * 更新企业归集配置
   */
  public async updateEnterpriseConfig(req: Request, res: Response): Promise<void> {
    try {
      const { enterpriseId } = req.params;
      const { collectionConfig, transferConfig } = req.body;

      logger.info(`📝 API请求: 更新企业 ${enterpriseId} 的配置`);

      const results = {
        collectionConfigUpdated: false,
        transferConfigUpdated: false
      };

      // 更新归集配置
      if (collectionConfig) {
        results.collectionConfigUpdated = await this.configManager.updateEnterpriseConfig(
          enterpriseId, 
          collectionConfig
        );
      }

      // 更新转账配置
      if (transferConfig) {
        results.transferConfigUpdated = await this.configManager.updateEnterpriseTransferConfig(
          enterpriseId, 
          transferConfig
        );
      }

      // 记录审计日志
      await this.auditLogger.logEnterpriseEvent(enterpriseId, 'config_updated', {
        collectionConfig,
        transferConfig,
        results,
        operator: req.user?.address || 'system',
        timestamp: new Date()
      });

      res.json({
        success: true,
        message: '企业配置更新完成',
        data: results
      });

    } catch (error) {
      logger.error('更新企业配置失败:', error);
      res.status(500).json({
        success: false,
        message: '更新企业配置失败',
        error: error instanceof Error ? error.message : String(error)
      });
    }
  }

  /**
   * 获取归集历史记录
   */
  public async getCollectionHistory(req: Request, res: Response): Promise<void> {
    try {
      const { enterpriseId } = req.params;
      const { page = 1, size = 20, startDate, endDate } = req.query;

      logger.info(`📊 API请求: 获取企业 ${enterpriseId} 的归集历史`);

      // TODO: 从数据库查询归集历史记录
      /*
      const query = `
        SELECT * FROM asset_collection_history 
        WHERE enterprise_id = $1
        ${startDate ? 'AND created_at >= $2' : ''}
        ${endDate ? 'AND created_at <= $3' : ''}
        ORDER BY created_at DESC
        LIMIT $4 OFFSET $5
      `;
      
      const params = [enterpriseId];
      if (startDate) params.push(startDate);
      if (endDate) params.push(endDate);
      params.push(size, (page - 1) * size);
      
      const records = await this.databaseService.query(query, params);
      const total = await this.databaseService.count('asset_collection_history', 
        { enterprise_id: enterpriseId });
      */

      // 临时返回模拟数据
      const records: any[] = [];
      const total = 0;

      res.json({
        success: true,
        data: {
          records,
          pagination: {
            page: parseInt(page as string),
            size: parseInt(size as string),
            total,
            pages: Math.ceil(total / parseInt(size as string))
          }
        }
      });

    } catch (error) {
      logger.error('获取归集历史失败:', error);
      res.status(500).json({
        success: false,
        message: '获取归集历史失败',
        error: error instanceof Error ? error.message : String(error)
      });
    }
  }

  /**
   * 获取转账历史记录
   */
  public async getTransferHistory(req: Request, res: Response): Promise<void> {
    try {
      const { enterpriseId } = req.params;
      const { page = 1, size = 20, status, startDate, endDate } = req.query;

      logger.info(`📊 API请求: 获取企业 ${enterpriseId} 的转账历史`);

      // TODO: 从数据库查询转账历史记录
      // 类似于归集历史的查询逻辑

      // 临时返回模拟数据
      const records: any[] = [];
      const total = 0;

      res.json({
        success: true,
        data: {
          records,
          pagination: {
            page: parseInt(page as string),
            size: parseInt(size as string),
            total,
            pages: Math.ceil(total / parseInt(size as string))
          }
        }
      });

    } catch (error) {
      logger.error('获取转账历史失败:', error);
      res.status(500).json({
        success: false,
        message: '获取转账历史失败',
        error: error instanceof Error ? error.message : String(error)
      });
    }
  }

  /**
   * 清理资源
   */
  public async cleanup(): Promise<void> {
    logger.info('🧹 清理资产调度器控制器资源...');
    
    if (this.scheduler) {
      this.scheduler.stop();
      this.scheduler = undefined;
    }
    
    await this.transferManager.cleanup();
    
    logger.info('✅ 资产调度器控制器清理完成');
  }
}
