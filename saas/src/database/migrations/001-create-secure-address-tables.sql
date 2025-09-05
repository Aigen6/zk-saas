-- 创建安全地址配置表和转账验证记录表
-- 执行时间: 2025-01-21

-- 创建安全地址配置表
CREATE TABLE IF NOT EXISTS secure_address_configs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    enterprise_id UUID NOT NULL,
    address_type VARCHAR(20) NOT NULL CHECK (address_type IN ('collection', 'withdrawal')),
    chain_id VARCHAR(10) NOT NULL,
    token_id VARCHAR(10),
    address VARCHAR(100) NOT NULL,
    description VARCHAR(500),
    image_remark TEXT,
    
    -- B端用户签名相关字段
    client_signature TEXT NOT NULL,
    client_signature_data TEXT NOT NULL,
    client_signed_at TIMESTAMP WITH TIME ZONE NOT NULL,
    client_public_key TEXT NOT NULL,
    
    -- 系统管理员签名相关字段
    admin_signature TEXT NOT NULL,
    admin_signature_data TEXT NOT NULL,
    admin_signed_at TIMESTAMP WITH TIME ZONE NOT NULL,
    admin_public_key TEXT NOT NULL,
    admin_operator_id VARCHAR(100) NOT NULL,
    
    -- 状态和验证字段
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'suspended', 'revoked')),
    signature_verified BOOLEAN DEFAULT FALSE,
    last_verified_at TIMESTAMP WITH TIME ZONE,
    
    -- 使用统计字段
    usage_count INTEGER DEFAULT 0,
    last_used_at TIMESTAMP WITH TIME ZONE,
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 创建唯一索引
CREATE UNIQUE INDEX IF NOT EXISTS idx_secure_address_configs_unique 
ON secure_address_configs (enterprise_id, address_type, chain_id, COALESCE(token_id, ''), address);

-- 创建其他索引
CREATE INDEX IF NOT EXISTS idx_secure_address_configs_enterprise_id ON secure_address_configs (enterprise_id);
CREATE INDEX IF NOT EXISTS idx_secure_address_configs_status ON secure_address_configs (status);
CREATE INDEX IF NOT EXISTS idx_secure_address_configs_signature_verified ON secure_address_configs (signature_verified);
CREATE INDEX IF NOT EXISTS idx_secure_address_configs_type_chain ON secure_address_configs (address_type, chain_id);

-- 创建转账验证记录表
CREATE TABLE IF NOT EXISTS transfer_verification_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    enterprise_id UUID NOT NULL,
    secure_address_config_id UUID,
    transfer_type VARCHAR(20) NOT NULL CHECK (transfer_type IN ('collection', 'withdrawal')),
    target_address VARCHAR(100) NOT NULL,
    amount VARCHAR(100) NOT NULL,
    token_id VARCHAR(10) NOT NULL,
    chain_id VARCHAR(10) NOT NULL,
    
    -- 验证结果字段
    client_signature_valid BOOLEAN NOT NULL,
    admin_signature_valid BOOLEAN NOT NULL,
    overall_verification_passed BOOLEAN NOT NULL,
    
    -- 验证详情字段
    verification_details JSONB NOT NULL,
    verification_error TEXT,
    
    -- 转账执行结果字段
    transfer_executed BOOLEAN DEFAULT FALSE,
    transfer_tx_hash VARCHAR(100),
    transfer_status VARCHAR(20) DEFAULT 'pending' CHECK (transfer_status IN ('pending', 'success', 'failed', 'skipped')),
    transfer_error TEXT,
    
    -- 关联信息字段
    related_order_id VARCHAR(100),
    related_withdrawal_id UUID,
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 创建索引
CREATE INDEX IF NOT EXISTS idx_transfer_verification_records_enterprise_id ON transfer_verification_records (enterprise_id);
CREATE INDEX IF NOT EXISTS idx_transfer_verification_records_secure_address_config_id ON transfer_verification_records (secure_address_config_id);
CREATE INDEX IF NOT EXISTS idx_transfer_verification_records_overall_verification_passed ON transfer_verification_records (overall_verification_passed);
CREATE INDEX IF NOT EXISTS idx_transfer_verification_records_transfer_executed ON transfer_verification_records (transfer_executed);
CREATE INDEX IF NOT EXISTS idx_transfer_verification_records_transfer_status ON transfer_verification_records (transfer_status);
CREATE INDEX IF NOT EXISTS idx_transfer_verification_records_related_order_id ON transfer_verification_records (related_order_id);
CREATE INDEX IF NOT EXISTS idx_transfer_verification_records_related_withdrawal_id ON transfer_verification_records (related_withdrawal_id);

-- 添加外键约束（如果企业表存在）
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'enterprises') THEN
        -- 添加安全地址配置表的外键约束
        IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints 
                      WHERE constraint_name = 'fk_secure_address_configs_enterprise_id') THEN
            ALTER TABLE secure_address_configs 
            ADD CONSTRAINT fk_secure_address_configs_enterprise_id 
            FOREIGN KEY (enterprise_id) REFERENCES enterprises(id) ON DELETE CASCADE;
        END IF;
        
        -- 添加转账验证记录表的外键约束
        IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints 
                      WHERE constraint_name = 'fk_transfer_verification_records_enterprise_id') THEN
            ALTER TABLE transfer_verification_records 
            ADD CONSTRAINT fk_transfer_verification_records_enterprise_id 
            FOREIGN KEY (enterprise_id) REFERENCES enterprises(id) ON DELETE CASCADE;
        END IF;
        
        -- 添加转账验证记录表到安全地址配置表的外键约束
        IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints 
                      WHERE constraint_name = 'fk_transfer_verification_records_secure_address_config_id') THEN
            ALTER TABLE transfer_verification_records 
            ADD CONSTRAINT fk_transfer_verification_records_secure_address_config_id 
            FOREIGN KEY (secure_address_config_id) REFERENCES secure_address_configs(id) ON DELETE SET NULL;
        END IF;
    END IF;
END $$;

-- 创建更新时间触发器函数（如果不存在）
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

-- 为安全地址配置表创建更新时间触发器
DROP TRIGGER IF EXISTS update_secure_address_configs_updated_at ON secure_address_configs;
CREATE TRIGGER update_secure_address_configs_updated_at 
    BEFORE UPDATE ON secure_address_configs 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- 为转账验证记录表创建更新时间触发器
DROP TRIGGER IF EXISTS update_transfer_verification_records_updated_at ON transfer_verification_records;
CREATE TRIGGER update_transfer_verification_records_updated_at 
    BEFORE UPDATE ON transfer_verification_records 
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- 创建安全地址配置视图（用于查询统计）
CREATE OR REPLACE VIEW secure_address_config_stats AS
SELECT 
    enterprise_id,
    address_type,
    chain_id,
    COUNT(*) as total_configs,
    COUNT(CASE WHEN status = 'active' THEN 1 END) as active_configs,
    COUNT(CASE WHEN signature_verified = true THEN 1 END) as verified_configs,
    SUM(usage_count) as total_usage,
    MAX(last_used_at) as last_usage_time,
    MAX(created_at) as last_config_created
FROM secure_address_configs
GROUP BY enterprise_id, address_type, chain_id;

-- 创建转账验证统计视图
CREATE OR REPLACE VIEW transfer_verification_stats AS
SELECT 
    enterprise_id,
    transfer_type,
    chain_id,
    DATE_TRUNC('day', created_at) as verification_date,
    COUNT(*) as total_verifications,
    COUNT(CASE WHEN overall_verification_passed = true THEN 1 END) as successful_verifications,
    COUNT(CASE WHEN transfer_executed = true THEN 1 END) as executed_transfers,
    COUNT(CASE WHEN transfer_status = 'success' THEN 1 END) as successful_transfers
FROM transfer_verification_records
GROUP BY enterprise_id, transfer_type, chain_id, DATE_TRUNC('day', created_at);

-- 插入示例数据（仅用于测试，生产环境请删除）
-- INSERT INTO secure_address_configs (
--     enterprise_id, address_type, chain_id, token_id, address, description,
--     client_signature, client_signature_data, client_signed_at, client_public_key,
--     admin_signature, admin_signature_data, admin_signed_at, admin_public_key, admin_operator_id,
--     status, signature_verified
-- ) VALUES (
--     'test-enterprise-id', 'withdrawal', '60', '0x01', '0x1234567890123456789012345678901234567890', '测试提现地址',
--     'test-client-signature', '{"test": "data"}', NOW(), 'test-client-public-key',
--     'test-admin-signature', '{"test": "data"}', NOW(), 'test-admin-public-key', 'admin-001',
--     'active', true
-- ) ON CONFLICT DO NOTHING;

COMMENT ON TABLE secure_address_configs IS '安全地址配置表，存储需要双重签名验证的收款和出款地址';
COMMENT ON TABLE transfer_verification_records IS '转账验证记录表，记录每次转账的签名验证和执行结果';
COMMENT ON VIEW secure_address_config_stats IS '安全地址配置统计视图';
COMMENT ON VIEW transfer_verification_stats IS '转账验证统计视图';
