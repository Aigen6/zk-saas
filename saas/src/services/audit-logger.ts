/**
 * 审计日志服务
 * 记录所有重要的配置变更和操作
 */
import { EnterpriseAuditLog, AdminOperationLog } from '../models';
import { createLogger } from '../utils/logger';

const logger = createLogger('AuditLogger');

export interface AuditContext {
  ipAddress: string;
  userAgent: string;
}

export interface EnterpriseAuditData {
  enterpriseId: string;
  operatorType: 'enterprise' | 'admin';
  operatorId: string;
  operatorName: string;
  action: string;
  resource: string;
  resourceId?: string;
  oldValues?: object;
  newValues?: object;
  changesSummary: string;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  context: AuditContext;
  success: boolean;
  errorMessage?: string;
}

export interface AdminAuditData {
  adminId: string;
  action: string;
  resource: string;
  resourceId?: string;
  details: object;
  context: AuditContext;
  success: boolean;
  errorMessage?: string;
}

export class AuditLoggerService {
  /**
   * 记录企业配置变更审计日志
   */
  static async logEnterpriseAudit(data: EnterpriseAuditData): Promise<void> {
    try {
      await EnterpriseAuditLog.create({
        enterpriseId: data.enterpriseId,
        operatorType: data.operatorType,
        operatorId: data.operatorId,
        operatorName: data.operatorName,
        action: data.action,
        resource: data.resource,
        resourceId: data.resourceId,
        oldValues: data.oldValues,
        newValues: data.newValues,
        changesSummary: data.changesSummary,
        riskLevel: data.riskLevel,
        ipAddress: data.context.ipAddress,
        userAgent: data.context.userAgent,
        success: data.success,
        errorMessage: data.errorMessage,
      });

      logger.info('企业审计日志记录成功', {
        enterpriseId: data.enterpriseId,
        action: data.action,
        resource: data.resource,
        riskLevel: data.riskLevel,
      });
    } catch (error) {
      logger.error('企业审计日志记录失败', error);
      // 审计日志记录失败不应影响主业务流程
    }
  }

  /**
   * 记录管理员操作审计日志
   */
  static async logAdminOperation(data: AdminAuditData): Promise<void> {
    try {
      await AdminOperationLog.create({
        adminId: data.adminId,
        action: data.action,
        resource: data.resource,
        resourceId: data.resourceId,
        details: data.details,
        ipAddress: data.context.ipAddress,
        userAgent: data.context.userAgent,
        success: data.success,
        errorMessage: data.errorMessage,
      });

      logger.info('管理员操作日志记录成功', {
        adminId: data.adminId,
        action: data.action,
        resource: data.resource,
      });
    } catch (error) {
      logger.error('管理员操作日志记录失败', error);
    }
  }

  /**
   * 记录自动归集配置变更
   */
  static async logAutoCollectionConfigChange(
    enterpriseId: string,
    operatorType: 'enterprise' | 'admin',
    operatorId: string,
    operatorName: string,
    oldConfig: any,
    newConfig: any,
    context: AuditContext
  ): Promise<void> {
    const changes: string[] = [];
    let riskLevel: 'low' | 'medium' | 'high' | 'critical' = 'low';

    // 检查目标地址变更
    if (oldConfig?.targetAddress !== newConfig?.targetAddress) {
      changes.push(`目标地址从 ${oldConfig?.targetAddress || '未设置'} 变更为 ${newConfig.targetAddress}`);
      riskLevel = 'critical'; // 地址变更是高风险操作
    }

    // 检查启用状态变更
    if (oldConfig?.enabled !== newConfig?.enabled) {
      changes.push(`归集状态从 ${oldConfig?.enabled ? '启用' : '禁用'} 变更为 ${newConfig.enabled ? '启用' : '禁用'}`);
      riskLevel = riskLevel === 'critical' ? 'critical' : 'high';
    }

    // 检查策略变更
    if (JSON.stringify(oldConfig?.strategies) !== JSON.stringify(newConfig?.strategies)) {
      changes.push('归集策略已更新');
      riskLevel = riskLevel === 'critical' ? 'critical' : 'medium';
    }

    await this.logEnterpriseAudit({
      enterpriseId,
      operatorType,
      operatorId,
      operatorName,
      action: 'UPDATE_AUTO_COLLECTION_CONFIG',
      resource: 'auto_collection_config',
      resourceId: newConfig.id,
      oldValues: oldConfig,
      newValues: newConfig,
      changesSummary: changes.join('; '),
      riskLevel,
      context,
      success: true,
    });
  }

  /**
   * 记录收款地址签名操作
   */
  static async logCollectionAddressSignature(
    enterpriseId: string,
    adminId: string,
    adminName: string,
    configId: string,
    targetAddress: string,
    approved: boolean,
    context: AuditContext,
    reason?: string
  ): Promise<void> {
    await this.logEnterpriseAudit({
      enterpriseId,
      operatorType: 'admin',
      operatorId: adminId,
      operatorName: adminName,
      action: approved ? 'APPROVE_COLLECTION_ADDRESS' : 'REJECT_COLLECTION_ADDRESS',
      resource: 'collection_address',
      resourceId: configId,
      newValues: {
        targetAddress,
        approved,
        reason,
      },
      changesSummary: `管理员${approved ? '批准' : '拒绝'}收款地址 ${targetAddress}${reason ? `, 原因: ${reason}` : ''}`,
      riskLevel: 'high',
      context,
      success: true,
    });
  }

  /**
   * 记录企业信息变更
   */
  static async logEnterpriseInfoChange(
    enterpriseId: string,
    operatorType: 'enterprise' | 'admin',
    operatorId: string,
    operatorName: string,
    oldInfo: any,
    newInfo: any,
    context: AuditContext
  ): Promise<void> {
    const changes: string[] = [];
    let riskLevel: 'low' | 'medium' | 'high' | 'critical' = 'low';

    // 检查关键信息变更
    const criticalFields = ['name', 'contactEmail', 'businessLicense'];
    const mediumFields = ['contactPhone', 'description', 'supportedChains'];
    const lowFields = ['webhookUrl', 'webhookEvents'];

    for (const field of criticalFields) {
      if (oldInfo?.[field] !== newInfo?.[field]) {
        changes.push(`${field} 从 "${oldInfo?.[field] || '未设置'}" 变更为 "${newInfo[field]}"`);
        riskLevel = 'critical';
      }
    }

    if (riskLevel !== 'critical') {
      for (const field of mediumFields) {
        if (oldInfo?.[field] !== newInfo?.[field]) {
          changes.push(`${field} 已更新`);
          riskLevel = riskLevel === 'high' ? 'high' : 'medium';
        }
      }
    }

    if (riskLevel === 'low') {
      for (const field of lowFields) {
        if (JSON.stringify(oldInfo?.[field]) !== JSON.stringify(newInfo?.[field])) {
          changes.push(`${field} 已更新`);
          riskLevel = 'low';
        }
      }
    }

    if (changes.length > 0) {
      await this.logEnterpriseAudit({
        enterpriseId,
        operatorType,
        operatorId,
        operatorName,
        action: 'UPDATE_ENTERPRISE_INFO',
        resource: 'enterprise',
        resourceId: enterpriseId,
        oldValues: oldInfo,
        newValues: newInfo,
        changesSummary: changes.join('; '),
        riskLevel,
        context,
        success: true,
      });
    }
  }

  /**
   * 记录密钥变更操作
   */
  static async logKeyChange(
    enterpriseId: string,
    operatorType: 'enterprise' | 'admin',
    operatorId: string,
    operatorName: string,
    keyType: 'api_key' | 'api_secret' | 'public_key',
    context: AuditContext
  ): Promise<void> {
    await this.logEnterpriseAudit({
      enterpriseId,
      operatorType,
      operatorId,
      operatorName,
      action: 'UPDATE_CREDENTIALS',
      resource: 'enterprise_credentials',
      resourceId: enterpriseId,
      changesSummary: `${keyType} 已重新生成`,
      riskLevel: 'critical', // 密钥变更是最高风险操作
      context,
      success: true,
    });
  }

  /**
   * 记录提现配置变更
   */
  static async logWithdrawalConfigChange(
    enterpriseId: string,
    operatorType: 'enterprise' | 'admin',
    operatorId: string,
    operatorName: string,
    oldConfig: any,
    newConfig: any,
    context: AuditContext
  ): Promise<void> {
    const changes: string[] = [];
    
    // 检查提现地址变更
    if (oldConfig?.withdrawalAddress !== newConfig?.withdrawalAddress) {
      changes.push(`提现地址从 ${oldConfig?.withdrawalAddress || '未设置'} 变更为 ${newConfig.withdrawalAddress}`);
    }

    // 检查手续费配置变更
    if (oldConfig?.feeConfig !== newConfig?.feeConfig) {
      changes.push('手续费配置已更新');
    }

    if (changes.length > 0) {
      await this.logEnterpriseAudit({
        enterpriseId,
        operatorType,
        operatorId,
        operatorName,
        action: 'UPDATE_WITHDRAWAL_CONFIG',
        resource: 'withdrawal_config',
        resourceId: enterpriseId,
        oldValues: oldConfig,
        newValues: newConfig,
        changesSummary: changes.join('; '),
        riskLevel: 'high', // 提现配置变更是高风险操作
        context,
        success: true,
      });
    }
  }

  /**
   * 获取企业审计日志
   */
  static async getEnterpriseAuditLogs(
    enterpriseId: string,
    options: {
      page?: number;
      pageSize?: number;
      action?: string;
      resource?: string;
      riskLevel?: string;
      startDate?: Date;
      endDate?: Date;
    } = {}
  ) {
    const {
      page = 1,
      pageSize = 50,
      action,
      resource,
      riskLevel,
      startDate,
      endDate,
    } = options;

    const where: any = { enterpriseId };

    if (action) where.action = action;
    if (resource) where.resource = resource;
    if (riskLevel) where.riskLevel = riskLevel;
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = startDate;
      if (endDate) where.createdAt.lte = endDate;
    }

    const { rows, count } = await EnterpriseAuditLog.findAndCountAll({
      where,
      order: [['createdAt', 'DESC']],
      limit: pageSize,
      offset: (page - 1) * pageSize,
    });

    return {
      logs: rows,
      total: count,
      page,
      pageSize,
      totalPages: Math.ceil(count / pageSize),
    };
  }
}

export default AuditLoggerService;
