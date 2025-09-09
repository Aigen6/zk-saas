#!/usr/bin/env node

/**
 * ZKPay转账定时任务服务
 * 
 * 独立运行的定时任务服务，用于：
 * 1. 扫描企业余额，创建转账订单
 * 2. 执行ZKPay隐私转账
 * 3. 重试失败的Webhook通知
 */

import { TransferScheduler } from './services/transfer-scheduler';
import { createLogger } from './utils/logger';
import config from './config';

const logger = createLogger('TransferSchedulerService');

class TransferSchedulerService {
  private scheduler: TransferScheduler;
  private isShuttingDown = false;

  constructor() {
    this.scheduler = new TransferScheduler();
    this.setupGracefulShutdown();
  }

  /**
   * 启动服务
   */
  async start(): Promise<void> {
    try {
      logger.info('🚀 启动ZKPay转账定时任务服务...');
      logger.info('📋 服务配置:');
      logger.info(`   - 余额扫描间隔: ${config.scheduler.balanceScanInterval}秒`);
      logger.info(`   - 转账执行间隔: ${config.scheduler.transferExecInterval}秒`);
      logger.info(`   - Webhook重试间隔: ${config.scheduler.webhookRetryInterval}秒`);
      logger.info(`   - 手动模式: ${config.scheduler.manualMode ? '是' : '否'}`);

      await this.scheduler.start();
      
      logger.info('✅ ZKPay转账定时任务服务启动成功');
      logger.info('📡 服务正在运行，按 Ctrl+C 停止...');

      // 如果是手动模式，提供手动触发选项
      if (config.scheduler.manualMode) {
        this.setupManualTriggers();
      }

      // 保持进程运行
      this.keepAlive();

    } catch (error) {
      logger.error('❌ 服务启动失败:', error);
      process.exit(1);
    }
  }

  /**
   * 停止服务
   */
  async stop(): Promise<void> {
    if (this.isShuttingDown) {
      return;
    }

    this.isShuttingDown = true;
    logger.info('🛑 正在停止ZKPay转账定时任务服务...');

    try {
      await this.scheduler.stop();
      logger.info('✅ ZKPay转账定时任务服务已停止');
      process.exit(0);
    } catch (error) {
      logger.error('❌ 服务停止失败:', error);
      process.exit(1);
    }
  }

  /**
   * 设置优雅关闭
   */
  private setupGracefulShutdown(): void {
    // 处理 SIGINT (Ctrl+C)
    process.on('SIGINT', async () => {
      logger.info('收到 SIGINT 信号，开始优雅关闭...');
      await this.stop();
    });

    // 处理 SIGTERM
    process.on('SIGTERM', async () => {
      logger.info('收到 SIGTERM 信号，开始优雅关闭...');
      await this.stop();
    });

    // 处理未捕获的异常
    process.on('uncaughtException', (error) => {
      logger.error('未捕获的异常:', error);
      process.exit(1);
    });

    process.on('unhandledRejection', (reason, promise) => {
      logger.error('未处理的Promise拒绝:', reason);
      process.exit(1);
    });
  }

  /**
   * 设置手动触发 (用于测试)
   */
  private setupManualTriggers(): void {
    logger.info('🎯 手动模式已启用，可用命令:');
    logger.info('   - 输入 "balance" 触发余额扫描');
    logger.info('   - 输入 "transfer" 触发转账执行');
    logger.info('   - 输入 "webhook" 触发Webhook重试');
    logger.info('   - 输入 "status" 查看服务状态');
    logger.info('   - 输入 "quit" 退出服务');

    process.stdin.setEncoding('utf8');
    process.stdin.on('data', async (input) => {
      const command = input.toString().trim().toLowerCase();

      try {
        switch (command) {
          case 'balance':
            logger.info('🔄 手动触发余额扫描...');
            await this.scheduler.manualBalanceScan();
            break;

          case 'transfer':
            logger.info('🔄 手动触发转账执行...');
            await this.scheduler.manualTransferExecution();
            break;

          case 'webhook':
            logger.info('🔄 手动触发Webhook重试...');
            await this.scheduler.manualWebhookRetry();
            break;

          case 'status':
            logger.info('📊 服务状态: 运行中');
            logger.info(`   - 配置: 余额扫描(${config.scheduler.balanceScanInterval}s), 转账执行(${config.scheduler.transferExecInterval}s), Webhook重试(${config.scheduler.webhookRetryInterval}s)`);
            break;

          case 'quit':
          case 'exit':
            logger.info('👋 用户请求退出服务');
            await this.stop();
            break;

          default:
            if (command) {
              logger.warn(`未知命令: ${command}`);
            }
            break;
        }
      } catch (error) {
        logger.error(`执行命令失败 (${command}):`, error);
      }
    });
  }

  /**
   * 保持进程运行
   */
  private keepAlive(): void {
    setInterval(() => {
      // 定期输出心跳日志 (每小时一次)
      const now = new Date();
      if (now.getMinutes() === 0 && now.getSeconds() < 10) {
        logger.info(`💓 ZKPay转账定时任务服务运行中... (${now.toLocaleString()})`);
      }
    }, 10000); // 每10秒检查一次
  }
}

// 启动服务
async function main() {
  const service = new TransferSchedulerService();
  await service.start();
}

// 如果直接运行此脚本
if (require.main === module) {
  main().catch((error) => {
    console.error('服务启动失败:', error);
    process.exit(1);
  });
}

export default TransferSchedulerService;

