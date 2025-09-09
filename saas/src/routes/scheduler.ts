/**
 * 定时任务调度器路由
 */

import { Router } from 'express';
import {
  triggerBalanceScan,
  triggerTransferExecution,
  triggerWebhookRetry,
  startScheduler,
  stopScheduler,
  getSchedulerStatus
} from '../controllers/scheduler';
import { authenticateAdmin } from '../middleware/admin-auth';

const router = Router();

/**
 * @swagger
 * /admin/scheduler/status:
 *   get:
 *     tags: [调度器管理]
 *     summary: 获取调度器状态
 *     security:
 *       - AdminAuth: []
 *     responses:
 *       200:
 *         description: 调度器状态信息
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   type: object
 *                   properties:
 *                     isRunning:
 *                       type: boolean
 *                       description: 调度器是否运行中
 *                     tasksCount:
 *                       type: integer
 *                       description: 活跃任务数量
 */
router.get('/status', authenticateAdmin, getSchedulerStatus);

/**
 * @swagger
 * /admin/scheduler/start:
 *   post:
 *     tags: [调度器管理]
 *     summary: 启动调度器服务
 *     security:
 *       - AdminAuth: []
 *     responses:
 *       200:
 *         description: 调度器启动成功
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 message:
 *                   type: string
 */
router.post('/start', authenticateAdmin, startScheduler);

/**
 * @swagger
 * /admin/scheduler/stop:
 *   post:
 *     tags: [调度器管理]
 *     summary: 停止调度器服务
 *     security:
 *       - AdminAuth: []
 *     responses:
 *       200:
 *         description: 调度器停止成功
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 message:
 *                   type: string
 */
router.post('/stop', authenticateAdmin, stopScheduler);

/**
 * @swagger
 * /admin/scheduler/balance-scan:
 *   post:
 *     tags: [调度器管理]
 *     summary: 手动触发余额扫描任务
 *     description: 扫描所有企业余额，创建需要的转账订单
 *     security:
 *       - AdminAuth: []
 *     responses:
 *       200:
 *         description: 余额扫描任务执行成功
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 message:
 *                   type: string
 *                 timestamp:
 *                   type: string
 *                   format: date-time
 */
router.post('/balance-scan', authenticateAdmin, triggerBalanceScan);

/**
 * @swagger
 * /admin/scheduler/transfer-execution:
 *   post:
 *     tags: [调度器管理]
 *     summary: 手动触发转账执行任务
 *     description: 执行所有待处理的转账订单
 *     security:
 *       - AdminAuth: []
 *     responses:
 *       200:
 *         description: 转账执行任务完成
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 message:
 *                   type: string
 *                 timestamp:
 *                   type: string
 *                   format: date-time
 */
router.post('/transfer-execution', authenticateAdmin, triggerTransferExecution);

/**
 * @swagger
 * /admin/scheduler/webhook-retry:
 *   post:
 *     tags: [调度器管理]
 *     summary: 手动触发Webhook重试任务
 *     description: 重试所有失败的Webhook通知
 *     security:
 *       - AdminAuth: []
 *     responses:
 *       200:
 *         description: Webhook重试任务完成
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 message:
 *                   type: string
 *                 timestamp:
 *                   type: string
 *                   format: date-time
 */
router.post('/webhook-retry', authenticateAdmin, triggerWebhookRetry);

export default router;
