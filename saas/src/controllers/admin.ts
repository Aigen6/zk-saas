/**
 * 管理员控制器
 * 处理管理端接口：收款地址审批、审计日志查询等
 */
import { Request, Response } from 'express';
import { AutoCollectionConfig, EnterpriseAuditLog, AdminOperationLog, AdminUser, Enterprise } from '../models';
import { AuditLoggerService } from '../services/audit-logger';
import { createLogger } from '../utils/logger';
import { ErrorCode, ApiResponse } from '../types';
import { Op } from 'sequelize';

const logger = createLogger('AdminController');

export class AdminController {
  /**
   * 4.1 查询待签名的收款地址
   */
  static async getPendingCollectionAddresses(req: Request, res: Response) {
    try {
      const { page = 1, pageSize = 20, chainId } = req.query;
      const adminInfo = (req as any).admin; // 从认证中间件获取

      const where: any = {
        targetAddressStatus: 'pending_signature'
      };

      if (chainId) {
        // 需要通过关联的strategies字段查询chainId
        where.strategies = {
          [Op.contains]: [{ chainId: chainId.toString() }]
        };
      }

      const { rows: configs, count } = await AutoCollectionConfig.findAndCountAll({
        where,
        include: [
          {
            model: Enterprise,
            as: 'enterprise',
            attributes: ['id', 'name', 'contactEmail', 'status'],
            required: false
          }
        ],
        order: [['createdAt', 'ASC']],
        limit: parseInt(pageSize as string),
        offset: (parseInt(page as string) - 1) * parseInt(pageSize as string)
      });

      const pendingAddresses = configs.map(config => ({
        configId: config.id,
        enterpriseId: config.enterpriseId,
        enterpriseName: (config as any).enterprise?.name,
        contactEmail: (config as any).enterprise?.contactEmail,
        targetAddress: config.targetAddress,
        submittedAt: config.createdAt,
        waitingDays: Math.floor((Date.now() - config.createdAt.getTime()) / (1000 * 60 * 60 * 24)),
        strategies: config.strategies
      }));

      // 记录管理员操作日志
      await AuditLoggerService.logAdminOperation({
        adminId: adminInfo.id,
        action: 'VIEW_PENDING_ADDRESSES',
        resource: 'collection_address',
        details: { page, pageSize, chainId, resultCount: count },
        context: {
          ipAddress: req.ip || req.connection.remoteAddress || 'unknown',
          userAgent: req.get('User-Agent') || 'unknown'
        },
        success: true
      });

      res.json({
        success: true,
        data: {
          pendingAddresses,
          total: count,
          page: parseInt(page as string),
          pageSize: parseInt(pageSize as string),
          totalPages: Math.ceil(count / parseInt(pageSize as string))
        },
        message: '查询成功',
        timestamp: Date.now()
      } as ApiResponse);
    } catch (error) {
      logger.error('查询待签名收款地址失败', error);
      res.status(500).json({
        success: false,
        errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
        message: '查询失败',
        timestamp: Date.now()
      } as ApiResponse);
    }
  }

  /**
   * 4.2 设置收款地址签名
   */
  static async signCollectionAddress(req: Request, res: Response) {
    try {
      const { configId } = req.params;
      const { approved, reason, salt, blockchainSignature } = req.body;
      const adminInfo = (req as any).admin;

      // 查找配置
      const config = await AutoCollectionConfig.findByPk(configId, {
        include: [
          {
            model: Enterprise,
            as: 'enterprise',
            attributes: ['id', 'name']
          }
        ]
      });

      if (!config) {
        return res.status(404).json({
          success: false,
          errorCode: ErrorCode.ENTERPRISE_CONFIG_NOT_FOUND,
          message: '配置不存在',
          timestamp: Date.now()
        } as ApiResponse);
      }

      if (config.targetAddressStatus !== 'pending_signature') {
        return res.status(400).json({
          success: false,
          errorCode: ErrorCode.INVALID_PARAMS,
          message: '该地址不需要签名确认',
          timestamp: Date.now()
        } as ApiResponse);
      }

      // 更新配置状态
      if (approved) {
        if (!salt || !blockchainSignature) {
          return res.status(400).json({
            success: false,
            errorCode: ErrorCode.INVALID_PARAMS,
            message: '批准时必须提供salt和区块链签名',
            timestamp: Date.now()
          } as ApiResponse);
        }

        await config.update({
          targetAddressStatus: 'verified',
          salt,
          blockchainSignature,
          approvedBy: adminInfo.id,
          approvedAt: new Date()
        });
      } else {
        await config.update({
          targetAddressStatus: 'rejected',
          rejectedBy: adminInfo.id,
          rejectedAt: new Date(),
          rejectionReason: reason
        });
      }

      // 记录企业审计日志
      await AuditLoggerService.logCollectionAddressSignature(
        config.enterpriseId,
        adminInfo.id,
        adminInfo.username,
        configId,
        config.targetAddress,
        approved,
        {
          ipAddress: req.ip || req.connection.remoteAddress || 'unknown',
          userAgent: req.get('User-Agent') || 'unknown'
        },
        reason
      );

      // 记录管理员操作日志
      await AuditLoggerService.logAdminOperation({
        adminId: adminInfo.id,
        action: 'SIGN_COLLECTION_ADDRESS',
        resource: 'collection_address',
        resourceId: configId,
        details: {
          targetAddress: config.targetAddress,
          approved,
          reason,
          salt: approved ? salt : undefined,
          blockchainSignature: approved ? blockchainSignature : undefined
        },
        context: {
          ipAddress: req.ip || req.connection.remoteAddress || 'unknown',
          userAgent: req.get('User-Agent') || 'unknown'
        },
        success: true
      });

      const responseData: any = {
        configId,
        targetAddress: config.targetAddress,
        status: approved ? 'verified' : 'rejected',
        processedAt: new Date().toISOString(),
        processedBy: adminInfo.username
      };

      if (approved) {
        responseData.salt = salt;
        responseData.blockchainSignature = blockchainSignature;
      } else {
        responseData.rejectionReason = reason;
      }

      res.json({
        success: true,
        data: responseData,
        message: approved ? '收款地址签名确认成功，自动归集配置已激活' : '收款地址已拒绝',
        timestamp: Date.now()
      } as ApiResponse);
    } catch (error) {
      logger.error('设置收款地址签名失败', error);
      res.status(500).json({
        success: false,
        errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
        message: '操作失败',
        timestamp: Date.now()
      } as ApiResponse);
    }
  }

  /**
   * 4.3 查询企业审计日志
   */
  static async getEnterpriseAuditLogs(req: Request, res: Response) {
    try {
      const { enterpriseId } = req.params;
      const {
        page = 1,
        pageSize = 50,
        action,
        resource,
        riskLevel,
        startDate,
        endDate
      } = req.query;
      const adminInfo = (req as any).admin;

      // 验证企业是否存在
      const enterprise = await Enterprise.findByPk(enterpriseId);
      if (!enterprise) {
        return res.status(404).json({
          success: false,
          errorCode: ErrorCode.ENTERPRISE_NOT_FOUND,
          message: '企业不存在',
          timestamp: Date.now()
        } as ApiResponse);
      }

      const options: any = {
        page: parseInt(page as string),
        pageSize: Math.min(parseInt(pageSize as string), 100), // 最大100条
        action: action as string,
        resource: resource as string,
        riskLevel: riskLevel as string
      };

      if (startDate) options.startDate = new Date(startDate as string);
      if (endDate) options.endDate = new Date(endDate as string);

      const result = await AuditLoggerService.getEnterpriseAuditLogs(enterpriseId, options);

      // 记录管理员操作日志
      await AuditLoggerService.logAdminOperation({
        adminId: adminInfo.id,
        action: 'VIEW_AUDIT_LOGS',
        resource: 'audit_logs',
        resourceId: enterpriseId,
        details: { 
          enterpriseName: enterprise.name,
          filters: options,
          resultCount: result.total
        },
        context: {
          ipAddress: req.ip || req.connection.remoteAddress || 'unknown',
          userAgent: req.get('User-Agent') || 'unknown'
        },
        success: true
      });

      res.json({
        success: true,
        data: result,
        message: '查询成功',
        timestamp: Date.now()
      } as ApiResponse);
    } catch (error) {
      logger.error('查询企业审计日志失败', error);
      res.status(500).json({
        success: false,
        errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
        message: '查询失败',
        timestamp: Date.now()
      } as ApiResponse);
    }
  }

  /**
   * 4.4 查询管理员操作日志
   */
  static async getAdminOperationLogs(req: Request, res: Response) {
    try {
      const {
        page = 1,
        pageSize = 50,
        adminId,
        action,
        resource,
        success,
        startDate,
        endDate
      } = req.query;
      const adminInfo = (req as any).admin;

      // 只有超级管理员可以查看所有管理员日志
      if (adminInfo.role !== 'super_admin') {
        return res.status(403).json({
          success: false,
          errorCode: ErrorCode.ADMIN_PERMISSION_REQUIRED,
          message: '权限不足，需要super_admin权限',
          timestamp: Date.now()
        } as ApiResponse);
      }

      const where: any = {};
      if (adminId) where.adminId = adminId;
      if (action) where.action = action;
      if (resource) where.resource = resource;
      if (success !== undefined) where.success = success === 'true';
      if (startDate || endDate) {
        where.createdAt = {};
        if (startDate) where.createdAt[Op.gte] = new Date(startDate as string);
        if (endDate) where.createdAt[Op.lte] = new Date(endDate as string);
      }

      const { rows: logs, count } = await AdminOperationLog.findAndCountAll({
        where,
        include: [
          {
            model: AdminUser,
            as: 'admin',
            attributes: ['username', 'email', 'role']
          }
        ],
        order: [['createdAt', 'DESC']],
        limit: Math.min(parseInt(pageSize as string), 100),
        offset: (parseInt(page as string) - 1) * Math.min(parseInt(pageSize as string), 100)
      });

      // 记录查看操作日志的操作
      await AuditLoggerService.logAdminOperation({
        adminId: adminInfo.id,
        action: 'VIEW_OPERATION_LOGS',
        resource: 'operation_logs',
        details: {
          filters: { adminId, action, resource, success, startDate, endDate },
          resultCount: count
        },
        context: {
          ipAddress: req.ip || req.connection.remoteAddress || 'unknown',
          userAgent: req.get('User-Agent') || 'unknown'
        },
        success: true
      });

      res.json({
        success: true,
        data: {
          logs,
          total: count,
          page: parseInt(page as string),
          pageSize: Math.min(parseInt(pageSize as string), 100),
          totalPages: Math.ceil(count / Math.min(parseInt(pageSize as string), 100))
        },
        message: '查询成功',
        timestamp: Date.now()
      } as ApiResponse);
    } catch (error) {
      logger.error('查询管理员操作日志失败', error);
      res.status(500).json({
        success: false,
        errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
        message: '查询失败',
        timestamp: Date.now()
      } as ApiResponse);
    }
  }

  /**
   * 获取审计统计信息
   */
  static async getAuditStatistics(req: Request, res: Response) {
    try {
      const { enterpriseId, days = 30 } = req.query;
      const adminInfo = (req as any).admin;

      const startDate = new Date();
      startDate.setDate(startDate.getDate() - parseInt(days as string));

      const where: any = {
        createdAt: {
          [Op.gte]: startDate
        }
      };

      if (enterpriseId) {
        where.enterpriseId = enterpriseId;
      }

      // 统计各风险等级的操作数量
      const riskLevelStats = await EnterpriseAuditLog.findAll({
        where,
        attributes: [
          'riskLevel',
          [require('sequelize').fn('COUNT', '*'), 'count']
        ],
        group: ['riskLevel'],
        raw: true
      });

      // 统计各操作类型的数量
      const actionStats = await EnterpriseAuditLog.findAll({
        where,
        attributes: [
          'action',
          [require('sequelize').fn('COUNT', '*'), 'count']
        ],
        group: ['action'],
        order: [[require('sequelize').fn('COUNT', '*'), 'DESC']],
        limit: 10,
        raw: true
      });

      // 统计失败操作
      const failedOperations = await EnterpriseAuditLog.count({
        where: {
          ...where,
          success: false
        }
      });

      const totalOperations = await EnterpriseAuditLog.count({ where });

      // 记录管理员操作日志
      await AuditLoggerService.logAdminOperation({
        adminId: adminInfo.id,
        action: 'VIEW_AUDIT_STATISTICS',
        resource: 'audit_statistics',
        details: { enterpriseId, days, totalOperations, failedOperations },
        context: {
          ipAddress: req.ip || req.connection.remoteAddress || 'unknown',
          userAgent: req.get('User-Agent') || 'unknown'
        },
        success: true
      });

      res.json({
        success: true,
        data: {
          period: `${days} 天`,
          totalOperations,
          failedOperations,
          successRate: totalOperations > 0 ? ((totalOperations - failedOperations) / totalOperations * 100).toFixed(2) + '%' : '100%',
          riskLevelStats,
          topActions: actionStats
        },
        message: '查询成功',
        timestamp: Date.now()
      } as ApiResponse);
    } catch (error) {
      logger.error('查询审计统计失败', error);
      res.status(500).json({
        success: false,
        errorCode: ErrorCode.INTERNAL_SERVER_ERROR,
        message: '查询失败',
        timestamp: Date.now()
      } as ApiResponse);
    }
  }
}

export default AdminController;
