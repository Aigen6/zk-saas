-- 最终设置和优化脚本
-- 执行时间: 2025-01-21
-- 注意：表名和字段名使用 Sequelize 生成的格式

-- 更新统计信息
ANALYZE;

-- 创建性能监控视图（使用正确的表名和字段名）
CREATE OR REPLACE VIEW enterprise_stats AS
SELECT 
    e.id,
    e.name,
    e."apiKey",
    e.status,
    COUNT(DISTINCT uw.id) as total_wallets,
    COUNT(DISTINCT uw.uid) as unique_users,
    COUNT(DISTINCT tr.id) as total_transfers,
    COUNT(CASE WHEN tr.status = 'completed' THEN 1 END) as completed_transfers,
    e."createdAt"
FROM enterprises e
LEFT JOIN user_wallets uw ON e.id = uw."enterpriseId"
LEFT JOIN transfer_orders tr ON e.id = tr."enterpriseId"
GROUP BY e.id, e.name, e."apiKey", e.status, e."createdAt";

-- 创建每日统计视图
CREATE OR REPLACE VIEW daily_transfer_stats AS
SELECT 
    "enterpriseId",
    DATE_TRUNC('day', "createdAt") as transfer_date,
    "chainId",
    "tokenId",
    COUNT(*) as transfer_count,
    COUNT(CASE WHEN status = 'completed' THEN 1 END) as completed_count,
    SUM(CASE WHEN status = 'completed' THEN amount::NUMERIC ELSE 0 END) as total_amount
FROM transfer_orders
GROUP BY "enterpriseId", DATE_TRUNC('day', "createdAt"), "chainId", "tokenId"
ORDER BY transfer_date DESC;

-- 设置数据库参数优化
-- 注意：这些设置需要根据实际服务器配置调整
-- ALTER SYSTEM SET shared_preload_libraries = 'pg_stat_statements';
-- ALTER SYSTEM SET track_activity_query_size = 2048;
-- ALTER SYSTEM SET log_min_duration_statement = 1000;

-- 创建数据库版本信息表
CREATE TABLE IF NOT EXISTS schema_version (
    version VARCHAR(20) PRIMARY KEY,
    description TEXT,
    "appliedAt" TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 记录当前schema版本
INSERT INTO schema_version (version, description) VALUES 
('2.0.0', 'Updated schema with Sequelize auto-sync and camelCase fields')
ON CONFLICT (version) DO NOTHING;

-- 输出初始化完成信息
DO $$
BEGIN
    RAISE NOTICE '===========================================';
    RAISE NOTICE 'ZK SaaS 数据库初始化完成！';
    RAISE NOTICE '===========================================';
    RAISE NOTICE '企业数量: %', (SELECT COUNT(*) FROM enterprises);
    RAISE NOTICE '管理员数量: %', (SELECT COUNT(*) FROM "AdminUser");
    RAISE NOTICE '用户钱包数量: %', (SELECT COUNT(*) FROM user_wallets);
    RAISE NOTICE '转账订单数量: %', (SELECT COUNT(*) FROM transfer_orders);
    RAISE NOTICE '自动归集配置数量: %', (SELECT COUNT(*) FROM "AutoCollectionConfig");
    RAISE NOTICE '全局合约数量: %', (SELECT COUNT(*) FROM "GlobalContract");
    RAISE NOTICE '企业合约配置数量: %', (SELECT COUNT(*) FROM "EnterpriseContract");
    RAISE NOTICE 'Wallet Factory地址: %', (SELECT string_agg("contractAddress", ', ') FROM "GlobalContract" WHERE "contractType" = 'wallet_factory' AND status = 'active');
    RAISE NOTICE '===========================================';
END $$;