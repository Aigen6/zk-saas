/**
 * 资产归集定时任务服务
 * 负责扫描企业钱包资产并执行自动归集和转账
 */

import cron from 'node-cron';
import { logger } from '../utils/logger';
import { AssetCollectionManager } from './asset-collection-manager';
import { EnterpriseConfigManager } from './enterprise-config-manager';
import { ZKPayTransferManager } from './zkpay-transfer-manager';
import { AuditLogger } from './audit-logger';

export interface CollectionTask {
  id: string;
  enterpriseId: string;
  taskType: 'collection' | 'transfer';
  status: 'pending' | 'running' | 'completed' | 'failed';
  createdAt: Date;
  updatedAt: Date;
  config: any;
  result?: any;
  error?: string;
}

export interface CollectionScheduleConfig {
  collectionInterval: string; // cron表达式
  transferInterval: string;   // cron表达式
  minCollectionAmount: string; // 最小归集金额（防止粉尘攻击）
  maxConcurrentTasks: number;  // 最大并发任务数
  retryAttempts: number;       // 重试次数
  retryDelay: number;          // 重试延迟（毫秒）
}

export class AssetCollectionScheduler {
  private collectionManager: AssetCollectionManager;
  private configManager: EnterpriseConfigManager;
  private transferManager: ZKPayTransferManager;
  private auditLogger: AuditLogger;
  private config: CollectionScheduleConfig;
  private runningTasks: Map<string, CollectionTask> = new Map();
  private collectionJob?: cron.ScheduledTask;
  private transferJob?: cron.ScheduledTask;

  constructor(
    collectionManager: AssetCollectionManager,
    configManager: EnterpriseConfigManager,
    transferManager: ZKPayTransferManager,
    auditLogger: AuditLogger,
    config: CollectionScheduleConfig
  ) {
    this.collectionManager = collectionManager;
    this.configManager = configManager;
    this.transferManager = transferManager;
    this.auditLogger = auditLogger;
    this.config = config;
  }

  /**
   * 启动定时任务调度器
   */
  public start(): void {
    logger.info('🚀 启动资产归集定时任务调度器');
    
    // 启动资产归集定时任务
    this.collectionJob = cron.schedule(this.config.collectionInterval, async () => {
      await this.executeCollectionCycle();
    }, {
      scheduled: false,
      timezone: 'Asia/Shanghai'
    });

    // 启动ZK Pay转账定时任务
    this.transferJob = cron.schedule(this.config.transferInterval, async () => {
      await this.executeTransferCycle();
    }, {
      scheduled: false,
      timezone: 'Asia/Shanghai'
    });

    // 启动定时任务
    this.collectionJob.start();
    this.transferJob.start();

    logger.info('✅ 定时任务调度器启动完成');
    logger.info(`📅 资产归集周期: ${this.config.collectionInterval}`);
    logger.info(`📅 ZK转账周期: ${this.config.transferInterval}`);
  }

  /**
   * 停止定时任务调度器
   */
  public stop(): void {
    logger.info('🛑 停止资产归集定时任务调度器');
    
    if (this.collectionJob) {
      this.collectionJob.stop();
      this.collectionJob.destroy();
    }
    
    if (this.transferJob) {
      this.transferJob.stop();
      this.transferJob.destroy();
    }

    logger.info('✅ 定时任务调度器已停止');
  }

  /**
   * 执行资产归集周期
   */
  private async executeCollectionCycle(): Promise<void> {
    const taskId = `collection_${Date.now()}`;
    logger.info(`🔄 开始执行资产归集周期 - 任务ID: ${taskId}`);

    try {
      // 检查并发任务限制
      if (this.runningTasks.size >= this.config.maxConcurrentTasks) {
        logger.warn('⚠️ 达到最大并发任务限制，跳过本次归集周期');
        return;
      }

      // 获取所有活跃企业
      const activeEnterprises = await this.configManager.getActiveEnterprises();
      logger.info(`📊 发现 ${activeEnterprises.length} 个活跃企业`);

      // 为每个企业创建归集任务
      const collectionPromises = activeEnterprises.map(enterprise => 
        this.executeEnterpriseCollection(enterprise.id, taskId)
      );

      // 并发执行归集任务
      const results = await Promise.allSettled(collectionPromises);
      
      // 统计结果
      const successful = results.filter(r => r.status === 'fulfilled').length;
      const failed = results.filter(r => r.status === 'rejected').length;

      logger.info(`✅ 资产归集周期完成 - 成功: ${successful}, 失败: ${failed}`);

      // 记录审计日志
      await this.auditLogger.logSystemEvent('asset_collection_cycle', {
        taskId,
        enterpriseCount: activeEnterprises.length,
        successful,
        failed,
        timestamp: new Date()
      });

    } catch (error) {
      logger.error('❌ 资产归集周期执行失败:', error);
      await this.auditLogger.logSystemError('asset_collection_cycle_error', {
        taskId,
        error: error instanceof Error ? error.message : String(error),
        timestamp: new Date()
      });
    }
  }

  /**
   * 执行ZK Pay转账周期
   */
  private async executeTransferCycle(): Promise<void> {
    const taskId = `transfer_${Date.now()}`;
    logger.info(`💸 开始执行ZK Pay转账周期 - 任务ID: ${taskId}`);

    try {
      // 检查并发任务限制
      if (this.runningTasks.size >= this.config.maxConcurrentTasks) {
        logger.warn('⚠️ 达到最大并发任务限制，跳过本次转账周期');
        return;
      }

      // 获取需要转账的企业
      const enterprisesForTransfer = await this.configManager.getEnterprisesWithTransferConfig();
      logger.info(`📊 发现 ${enterprisesForTransfer.length} 个企业需要执行转账`);

      // 为每个企业创建转账任务
      const transferPromises = enterprisesForTransfer.map(enterprise => 
        this.executeEnterpriseTransfer(enterprise.id, taskId)
      );

      // 并发执行转账任务
      const results = await Promise.allSettled(transferPromises);
      
      // 统计结果
      const successful = results.filter(r => r.status === 'fulfilled').length;
      const failed = results.filter(r => r.status === 'rejected').length;

      logger.info(`✅ ZK Pay转账周期完成 - 成功: ${successful}, 失败: ${failed}`);

      // 记录审计日志
      await this.auditLogger.logSystemEvent('zkpay_transfer_cycle', {
        taskId,
        enterpriseCount: enterprisesForTransfer.length,
        successful,
        failed,
        timestamp: new Date()
      });

    } catch (error) {
      logger.error('❌ ZK Pay转账周期执行失败:', error);
      await this.auditLogger.logSystemError('zkpay_transfer_cycle_error', {
        taskId,
        error: error instanceof Error ? error.message : String(error),
        timestamp: new Date()
      });
    }
  }

  /**
   * 执行单个企业的资产归集
   */
  private async executeEnterpriseCollection(enterpriseId: string, parentTaskId: string): Promise<void> {
    const taskId = `${parentTaskId}_${enterpriseId}`;
    const task: CollectionTask = {
      id: taskId,
      enterpriseId,
      taskType: 'collection',
      status: 'running',
      createdAt: new Date(),
      updatedAt: new Date(),
      config: { minAmount: this.config.minCollectionAmount }
    };

    this.runningTasks.set(taskId, task);

    try {
      logger.info(`🏢 开始企业资产归集 - 企业ID: ${enterpriseId}`);

      // 获取企业配置
      const enterpriseConfig = await this.configManager.getEnterpriseConfig(enterpriseId);
      if (!enterpriseConfig.collectionEnabled) {
        logger.info(`⏭️ 企业 ${enterpriseId} 未启用资产归集，跳过`);
        task.status = 'completed';
        task.result = { skipped: true, reason: 'collection_disabled' };
        return;
      }

      // 执行资产扫描和归集
      const collectionResult = await this.collectionManager.collectEnterpriseAssets(
        enterpriseId,
        this.config.minCollectionAmount,
        enterpriseConfig
      );

      // 更新任务状态
      task.status = 'completed';
      task.result = collectionResult;
      task.updatedAt = new Date();

      logger.info(`✅ 企业 ${enterpriseId} 资产归集完成:`, collectionResult);

      // 记录审计日志
      await this.auditLogger.logEnterpriseEvent(enterpriseId, 'asset_collection', {
        taskId,
        result: collectionResult,
        timestamp: new Date()
      });

    } catch (error) {
      logger.error(`❌ 企业 ${enterpriseId} 资产归集失败:`, error);
      
      task.status = 'failed';
      task.error = error instanceof Error ? error.message : String(error);
      task.updatedAt = new Date();

      // 记录审计日志
      await this.auditLogger.logEnterpriseError(enterpriseId, 'asset_collection_error', {
        taskId,
        error: task.error,
        timestamp: new Date()
      });

      // 根据配置进行重试
      await this.scheduleRetry(task);

    } finally {
      // 清理运行中的任务
      this.runningTasks.delete(taskId);
    }
  }

  /**
   * 执行单个企业的ZK Pay转账
   */
  private async executeEnterpriseTransfer(enterpriseId: string, parentTaskId: string): Promise<void> {
    const taskId = `${parentTaskId}_${enterpriseId}`;
    const task: CollectionTask = {
      id: taskId,
      enterpriseId,
      taskType: 'transfer',
      status: 'running',
      createdAt: new Date(),
      updatedAt: new Date(),
      config: {}
    };

    this.runningTasks.set(taskId, task);

    try {
      logger.info(`💸 开始企业ZK Pay转账 - 企业ID: ${enterpriseId}`);

      // 获取企业转账配置
      const transferConfig = await this.configManager.getEnterpriseTransferConfig(enterpriseId);
      if (!transferConfig.enabled) {
        logger.info(`⏭️ 企业 ${enterpriseId} 未启用ZK Pay转账，跳过`);
        task.status = 'completed';
        task.result = { skipped: true, reason: 'transfer_disabled' };
        return;
      }

      // 执行ZK Pay转账
      const transferResult = await this.transferManager.executeEnterpriseTransfer(
        enterpriseId,
        transferConfig
      );

      // 更新任务状态
      task.status = 'completed';
      task.result = transferResult;
      task.updatedAt = new Date();

      logger.info(`✅ 企业 ${enterpriseId} ZK Pay转账完成:`, transferResult);

      // 记录审计日志
      await this.auditLogger.logEnterpriseEvent(enterpriseId, 'zkpay_transfer', {
        taskId,
        result: transferResult,
        timestamp: new Date()
      });

    } catch (error) {
      logger.error(`❌ 企业 ${enterpriseId} ZK Pay转账失败:`, error);
      
      task.status = 'failed';
      task.error = error instanceof Error ? error.message : String(error);
      task.updatedAt = new Date();

      // 记录审计日志
      await this.auditLogger.logEnterpriseError(enterpriseId, 'zkpay_transfer_error', {
        taskId,
        error: task.error,
        timestamp: new Date()
      });

      // 根据配置进行重试
      await this.scheduleRetry(task);

    } finally {
      // 清理运行中的任务
      this.runningTasks.delete(taskId);
    }
  }

  /**
   * 调度任务重试
   */
  private async scheduleRetry(task: CollectionTask): Promise<void> {
    if (this.config.retryAttempts <= 0) {
      return;
    }

    logger.info(`🔄 调度任务重试 - 任务ID: ${task.id}, 延迟: ${this.config.retryDelay}ms`);

    setTimeout(async () => {
      try {
        if (task.taskType === 'collection') {
          await this.executeEnterpriseCollection(task.enterpriseId, `retry_${task.id}`);
        } else if (task.taskType === 'transfer') {
          await this.executeEnterpriseTransfer(task.enterpriseId, `retry_${task.id}`);
        }
      } catch (error) {
        logger.error(`❌ 任务重试失败 - 任务ID: ${task.id}:`, error);
      }
    }, this.config.retryDelay);
  }

  /**
   * 获取当前运行中的任务状态
   */
  public getRunningTasks(): CollectionTask[] {
    return Array.from(this.runningTasks.values());
  }

  /**
   * 获取任务统计信息
   */
  public getTaskStats(): {
    running: number;
    maxConcurrent: number;
    collectionEnabled: boolean;
    transferEnabled: boolean;
  } {
    return {
      running: this.runningTasks.size,
      maxConcurrent: this.config.maxConcurrentTasks,
      collectionEnabled: this.collectionJob?.running || false,
      transferEnabled: this.transferJob?.running || false
    };
  }
}
