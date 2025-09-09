/**
 * 定时任务调度器控制器
 * 提供手动触发定时任务的API接口
 */

import { Request, Response } from 'express';
import { createLogger } from '../utils/logger';
import { TransferScheduler } from '../services/transfer-scheduler';

const logger = createLogger('SchedulerController');

// 全局调度器实例
let schedulerInstance: TransferScheduler | null = null;

/**
 * 获取调度器实例
 */
function getSchedulerInstance(): TransferScheduler {
  if (!schedulerInstance) {
    schedulerInstance = new TransferScheduler();
  }
  return schedulerInstance;
}

/**
 * 手动触发余额扫描任务
 */
export const triggerBalanceScan = async (req: Request, res: Response): Promise<void> => {
  try {
    logger.info('🔄 管理员手动触发余额扫描任务');
    
    const scheduler = getSchedulerInstance();
    await scheduler.manualBalanceScan();
    
    res.json({
      success: true,
      message: '余额扫描任务执行完成',
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    logger.error('余额扫描任务执行失败:', error);
    res.status(500).json({
      success: false,
      message: '余额扫描任务执行失败',
      error: (error as Error).message
    });
  }
};

/**
 * 手动触发转账执行任务
 */
export const triggerTransferExecution = async (req: Request, res: Response): Promise<void> => {
  try {
    logger.info('🔄 管理员手动触发转账执行任务');
    
    const scheduler = getSchedulerInstance();
    await scheduler.manualTransferExecution();
    
    res.json({
      success: true,
      message: '转账执行任务完成',
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    logger.error('转账执行任务失败:', error);
    res.status(500).json({
      success: false,
      message: '转账执行任务失败',
      error: (error as Error).message
    });
  }
};

/**
 * 手动触发Webhook重试任务
 */
export const triggerWebhookRetry = async (req: Request, res: Response): Promise<void> => {
  try {
    logger.info('🔄 管理员手动触发Webhook重试任务');
    
    const scheduler = getSchedulerInstance();
    await scheduler.manualWebhookRetry();
    
    res.json({
      success: true,
      message: 'Webhook重试任务完成',
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    logger.error('Webhook重试任务失败:', error);
    res.status(500).json({
      success: false,
      message: 'Webhook重试任务失败',
      error: (error as Error).message
    });
  }
};

/**
 * 启动调度器服务
 */
export const startScheduler = async (req: Request, res: Response): Promise<void> => {
  try {
    logger.info('🚀 管理员启动调度器服务');
    
    const scheduler = getSchedulerInstance();
    await scheduler.start();
    
    res.json({
      success: true,
      message: '调度器服务启动成功',
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    logger.error('调度器服务启动失败:', error);
    res.status(500).json({
      success: false,
      message: '调度器服务启动失败',
      error: (error as Error).message
    });
  }
};

/**
 * 停止调度器服务
 */
export const stopScheduler = async (req: Request, res: Response): Promise<void> => {
  try {
    logger.info('🛑 管理员停止调度器服务');
    
    const scheduler = getSchedulerInstance();
    await scheduler.stop();
    
    res.json({
      success: true,
      message: '调度器服务已停止',
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    logger.error('调度器服务停止失败:', error);
    res.status(500).json({
      success: false,
      message: '调度器服务停止失败',
      error: (error as Error).message
    });
  }
};

/**
 * 获取调度器状态
 */
export const getSchedulerStatus = async (req: Request, res: Response): Promise<void> => {
  try {
    const scheduler = getSchedulerInstance();
    
    res.json({
      success: true,
      data: {
        isRunning: (scheduler as any).isRunning || false,
        tasksCount: (scheduler as any).tasks?.length || 0
      },
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    logger.error('获取调度器状态失败:', error);
    res.status(500).json({
      success: false,
      message: '获取调度器状态失败',
      error: (error as Error).message
    });
  }
};
