/**
 * 统计视图模型
 * 使用Sequelize自动迁移创建数据库视图
 */

import { DataTypes, Model, Optional } from 'sequelize';
import { sequelize } from './index';

// 转账订单统计视图
export interface TransferOrderStatsAttributes {
  total_orders: number;
  pending_orders: number;
  verified_orders: number;
  executing_orders: number;
  completed_orders: number;
  failed_orders: number;
  cancelled_orders: number;
  today_orders: number;
  today_completed: number;
  today_failed: number;
  total_transferred_amount: string;
  today_transferred_amount: string;
  first_order_time?: Date;
  last_order_time?: Date;
  last_completed_time?: Date;
}

export class TransferOrderStats extends Model<TransferOrderStatsAttributes> implements TransferOrderStatsAttributes {
  public total_orders!: number;
  public pending_orders!: number;
  public verified_orders!: number;
  public executing_orders!: number;
  public completed_orders!: number;
  public failed_orders!: number;
  public cancelled_orders!: number;
  public today_orders!: number;
  public today_completed!: number;
  public today_failed!: number;
  public total_transferred_amount!: string;
  public today_transferred_amount!: string;
  public first_order_time?: Date;
  public last_order_time?: Date;
  public last_completed_time?: Date;
}

// 企业余额统计视图
export interface EnterpriseBalanceStatsAttributes {
  total_enterprises: number;
  active_enterprises: number;
  enterprises_above_threshold: number;
  total_balance_sum: string;
  available_balance_sum: string;
  locked_balance_sum: string;
  usdt_balances: number;
  usdc_balances: number;
  eth_balances: number;
  last_balance_update?: Date;
  transferred_today: number;
}

export class EnterpriseBalanceStats extends Model<EnterpriseBalanceStatsAttributes> implements EnterpriseBalanceStatsAttributes {
  public total_enterprises!: number;
  public active_enterprises!: number;
  public enterprises_above_threshold!: number;
  public total_balance_sum!: string;
  public available_balance_sum!: string;
  public locked_balance_sum!: string;
  public usdt_balances!: number;
  public usdc_balances!: number;
  public eth_balances!: number;
  public last_balance_update?: Date;
  public transferred_today!: number;
}

// Webhook统计视图
export interface WebhookStatsAttributes {
  total_deposits: number;
  deposits_webhook_sent: number;
  deposits_pending_webhook: number;
  deposits_webhook_failed: number;
  avg_deposit_retry_count?: number;
  total_transfers: number;
  transfers_webhook_sent: number;
  transfers_pending_webhook: number;
  transfers_webhook_failed: number;
  avg_transfer_retry_count?: number;
  deposit_webhook_success_rate?: number;
  transfer_webhook_success_rate?: number;
}

export class WebhookStats extends Model<WebhookStatsAttributes> implements WebhookStatsAttributes {
  public total_deposits!: number;
  public deposits_webhook_sent!: number;
  public deposits_pending_webhook!: number;
  public deposits_webhook_failed!: number;
  public avg_deposit_retry_count?: number;
  public total_transfers!: number;
  public transfers_webhook_sent!: number;
  public transfers_pending_webhook!: number;
  public transfers_webhook_failed!: number;
  public avg_transfer_retry_count?: number;
  public deposit_webhook_success_rate?: number;
  public transfer_webhook_success_rate?: number;
}

// 系统健康状态视图
export interface SystemHealthStatsAttributes {
  transfer_orders_active: boolean;
  deposits_active: boolean;
  balances_active: boolean;
  transfer_error_rate_24h?: number;
  stuck_transfer_orders: number;
  failed_webhook_deposits: number;
  avg_transfer_completion_minutes?: number;
  last_checked: Date;
}

export class SystemHealthStats extends Model<SystemHealthStatsAttributes> implements SystemHealthStatsAttributes {
  public transfer_orders_active!: boolean;
  public deposits_active!: boolean;
  public balances_active!: boolean;
  public transfer_error_rate_24h?: number;
  public stuck_transfer_orders!: number;
  public failed_webhook_deposits!: number;
  public avg_transfer_completion_minutes?: number;
  public last_checked!: Date;
}

// 注意：这些是视图，不是表，所以我们使用原生SQL来创建
// Sequelize会在sync时执行这些SQL语句

export async function createStatsViews() {
  // 1. 转账订单统计视图
  await sequelize.query(`
    CREATE OR REPLACE VIEW transfer_order_stats AS
    SELECT 
        COUNT(*) as total_orders,
        COUNT(CASE WHEN status = 'pending' THEN 1 END) as pending_orders,
        COUNT(CASE WHEN status = 'signature_verified' THEN 1 END) as verified_orders,
        COUNT(CASE WHEN status = 'executing' THEN 1 END) as executing_orders,
        COUNT(CASE WHEN status = 'completed' THEN 1 END) as completed_orders,
        COUNT(CASE WHEN status = 'failed' THEN 1 END) as failed_orders,
        COUNT(CASE WHEN status = 'cancelled' THEN 1 END) as cancelled_orders,
        
        -- 今日统计
        COUNT(CASE WHEN DATE("createdAt") = CURRENT_DATE THEN 1 END) as today_orders,
        COUNT(CASE WHEN DATE("createdAt") = CURRENT_DATE AND status = 'completed' THEN 1 END) as today_completed,
        COUNT(CASE WHEN DATE("createdAt") = CURRENT_DATE AND status = 'failed' THEN 1 END) as today_failed,
        
        -- 金额统计
        COALESCE(SUM(CASE WHEN status = 'completed' THEN CAST(request_amount AS NUMERIC) END), 0)::text as total_transferred_amount,
        COALESCE(SUM(CASE WHEN DATE("createdAt") = CURRENT_DATE AND status = 'completed' THEN CAST(request_amount AS NUMERIC) END), 0)::text as today_transferred_amount,
        
        -- 时间统计
        MIN("createdAt") as first_order_time,
        MAX("createdAt") as last_order_time,
        MAX(CASE WHEN status = 'completed' THEN completed_at END) as last_completed_time
    FROM transfer_orders;
  `);

  // 2. 企业余额统计视图
  await sequelize.query(`
    CREATE OR REPLACE VIEW enterprise_balance_stats AS
    SELECT 
        COUNT(*) as total_enterprises,
        COUNT(CASE WHEN is_active = true THEN 1 END) as active_enterprises,
        COUNT(CASE WHEN CAST(available_balance AS NUMERIC) > CAST(transfer_threshold AS NUMERIC) THEN 1 END) as enterprises_above_threshold,
        
        -- 余额统计
        COALESCE(SUM(CAST(total_balance AS NUMERIC)), 0)::text as total_balance_sum,
        COALESCE(SUM(CAST(available_balance AS NUMERIC)), 0)::text as available_balance_sum,
        COALESCE(SUM(CAST(locked_balance AS NUMERIC)), 0)::text as locked_balance_sum,
        
        -- 按代币统计
        COUNT(CASE WHEN token_symbol = 'USDT' THEN 1 END) as usdt_balances,
        COUNT(CASE WHEN token_symbol = 'USDC' THEN 1 END) as usdc_balances,
        COUNT(CASE WHEN token_symbol = 'ETH' THEN 1 END) as eth_balances,
        
        -- 时间统计
        MAX(updated_at) as last_balance_update,
        COUNT(CASE WHEN last_transfer_at IS NOT NULL AND last_transfer_at > NOW() - INTERVAL '24 hours' THEN 1 END) as transferred_today
    FROM enterprise_balances
    WHERE is_active = true;
  `);

  // 3. Webhook统计视图
  await sequelize.query(`
    CREATE OR REPLACE VIEW webhook_stats AS
    SELECT 
        -- 充值Webhook统计
        (SELECT COUNT(*) FROM deposit_records) as total_deposits,
        (SELECT COUNT(*) FROM deposit_records WHERE webhook_sent = true) as deposits_webhook_sent,
        (SELECT COUNT(*) FROM deposit_records WHERE webhook_sent = false AND webhook_retry_count < 5) as deposits_pending_webhook,
        (SELECT COUNT(*) FROM deposit_records WHERE webhook_sent = false AND webhook_retry_count >= 5) as deposits_webhook_failed,
        (SELECT AVG(webhook_retry_count) FROM deposit_records WHERE webhook_sent = true) as avg_deposit_retry_count,
        
        -- 转账Webhook统计  
        (SELECT COUNT(*) FROM transfer_orders) as total_transfers,
        (SELECT COUNT(*) FROM transfer_orders WHERE webhook_sent = true) as transfers_webhook_sent,
        (SELECT COUNT(*) FROM transfer_orders WHERE webhook_sent = false AND webhook_retry_count < 5) as transfers_pending_webhook,
        (SELECT COUNT(*) FROM transfer_orders WHERE webhook_sent = false AND webhook_retry_count >= 5) as transfers_webhook_failed,
        (SELECT AVG(webhook_retry_count) FROM transfer_orders WHERE webhook_sent = true) as avg_transfer_retry_count,
        
        -- 成功率统计
        ROUND(
            (SELECT COUNT(*) FROM deposit_records WHERE webhook_sent = true) * 100.0 / 
            NULLIF((SELECT COUNT(*) FROM deposit_records), 0), 
            2
        ) as deposit_webhook_success_rate,
        ROUND(
            (SELECT COUNT(*) FROM transfer_orders WHERE webhook_sent = true) * 100.0 / 
            NULLIF((SELECT COUNT(*) FROM transfer_orders), 0), 
            2
        ) as transfer_webhook_success_rate;
  `);

  // 4. 系统健康状态视图
  await sequelize.query(`
    CREATE OR REPLACE VIEW system_health_stats AS
    SELECT 
        -- 最近活动检查（1小时内）
        (SELECT COUNT(*) FROM transfer_orders WHERE "createdAt" > NOW() - INTERVAL '1 hour') > 0 as transfer_orders_active,
        (SELECT COUNT(*) FROM deposit_records WHERE "createdAt" > NOW() - INTERVAL '1 hour') > 0 as deposits_active,
        (SELECT COUNT(*) FROM enterprise_balances WHERE updated_at > NOW() - INTERVAL '1 hour') > 0 as balances_active,
        
        -- 错误率检查（24小时内）
        ROUND(
            (SELECT COUNT(*) FROM transfer_orders WHERE "createdAt" > NOW() - INTERVAL '24 hours' AND status = 'failed') * 100.0 / 
            NULLIF((SELECT COUNT(*) FROM transfer_orders WHERE "createdAt" > NOW() - INTERVAL '24 hours'), 0), 
            2
        ) as transfer_error_rate_24h,
        
        -- 积压检查
        (SELECT COUNT(*) FROM transfer_orders WHERE status IN ('pending', 'signature_verified') AND "createdAt" < NOW() - INTERVAL '30 minutes') as stuck_transfer_orders,
        (SELECT COUNT(*) FROM deposit_records WHERE webhook_sent = false AND webhook_retry_count >= 5) as failed_webhook_deposits,
        
        -- 性能指标
        (SELECT AVG(EXTRACT(EPOCH FROM (completed_at - "createdAt")) / 60.0) FROM transfer_orders WHERE status = 'completed' AND completed_at IS NOT NULL) as avg_transfer_completion_minutes,
        
        NOW() as last_checked;
  `);

  // 5. 创建索引以提高视图查询性能
  await sequelize.query(`CREATE INDEX IF NOT EXISTS idx_transfer_orders_status_created ON transfer_orders(status, "createdAt");`);
  await sequelize.query(`CREATE INDEX IF NOT EXISTS idx_transfer_orders_completed_at ON transfer_orders(completed_at) WHERE status = 'completed';`);
  await sequelize.query(`CREATE INDEX IF NOT EXISTS idx_deposit_records_webhook ON deposit_records(webhook_sent, webhook_retry_count);`);
  await sequelize.query(`CREATE INDEX IF NOT EXISTS idx_transfer_orders_webhook ON transfer_orders(webhook_sent, webhook_retry_count);`);
  await sequelize.query(`CREATE INDEX IF NOT EXISTS idx_enterprise_balances_active ON enterprise_balances(is_active, updated_at);`);

  console.log('✅ 统计视图创建完成');
}

// 在数据库同步后创建视图
export async function initializeStatsViews() {
  try {
    await createStatsViews();
  } catch (error) {
    console.error('❌ 创建统计视图失败:', error);
    throw error;
  }
}

