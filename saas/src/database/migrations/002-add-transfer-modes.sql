-- 添加转账模式配置字段到企业表
-- 执行时间: 2025-01-21
-- 用途: 支持两种转账模式：自动转账（需要回款地址+签名）、用户自提（需要发起者地址+签名）

-- 1. 为企业表添加转账模式相关字段
ALTER TABLE enterprises 
ADD COLUMN IF NOT EXISTS withdrawal_mode VARCHAR(20) DEFAULT 'self_service' 
CHECK (withdrawal_mode IN ('self_service', 'auto_transfer'));

ALTER TABLE enterprises 
ADD COLUMN IF NOT EXISTS auto_transfer_enabled BOOLEAN DEFAULT false;

ALTER TABLE enterprises 
ADD COLUMN IF NOT EXISTS auto_transfer_threshold DECIMAL(20,8) DEFAULT 0;

ALTER TABLE enterprises 
ADD COLUMN IF NOT EXISTS auto_transfer_delay_minutes INTEGER DEFAULT 0;

ALTER TABLE enterprises 
ADD COLUMN IF NOT EXISTS transfer_mode_updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;

-- 2. 创建用户回款地址配置表（自动转账模式使用）
CREATE TABLE IF NOT EXISTS user_return_addresses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    enterprise_id UUID NOT NULL,
    uid VARCHAR(100) NOT NULL,
    chain_id VARCHAR(10) NOT NULL,
    token_id VARCHAR(10) NOT NULL,
    return_address VARCHAR(100) NOT NULL,
    
    -- 管理员签名验证字段
    admin_signature TEXT NOT NULL,
    admin_signature_data TEXT NOT NULL,
    admin_signed_at TIMESTAMP WITH TIME ZONE NOT NULL,
    admin_public_key TEXT NOT NULL,
    admin_operator_id VARCHAR(100) NOT NULL,
    
    -- 状态和验证字段
    status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'revoked')),
    signature_verified BOOLEAN DEFAULT FALSE,
    last_verified_at TIMESTAMP WITH TIME ZONE,
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT fk_user_return_addresses_enterprise_id 
    FOREIGN KEY (enterprise_id) REFERENCES enterprises(id) ON DELETE CASCADE,
    
    -- 确保每个用户每个链每个代币只有一个回款地址
    UNIQUE(enterprise_id, uid, chain_id, token_id)
);

-- 3. 创建提款发起者地址配置表（用户自提模式使用）
CREATE TABLE IF NOT EXISTS withdrawal_initiator_addresses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    enterprise_id UUID NOT NULL,
    initiator_type VARCHAR(20) NOT NULL CHECK (initiator_type IN ('user', 'admin')),
    initiator_id VARCHAR(100) NOT NULL, -- 用户ID或管理员ID
    chain_id VARCHAR(10) NOT NULL,
    token_id VARCHAR(10) NOT NULL,
    initiator_address VARCHAR(100) NOT NULL,
    
    -- 管理员签名验证字段
    admin_signature TEXT NOT NULL,
    admin_signature_data TEXT NOT NULL,
    admin_signed_at TIMESTAMP WITH TIME ZONE NOT NULL,
    admin_public_key TEXT NOT NULL,
    admin_operator_id VARCHAR(100) NOT NULL,
    
    -- 状态和验证字段
    status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'revoked')),
    signature_verified BOOLEAN DEFAULT FALSE,
    last_verified_at TIMESTAMP WITH TIME ZONE,
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    
    CONSTRAINT fk_withdrawal_initiator_addresses_enterprise_id 
    FOREIGN KEY (enterprise_id) REFERENCES enterprises(id) ON DELETE CASCADE,
    
    -- 确保每个发起者每个链每个代币只有一个地址
    UNIQUE(enterprise_id, initiator_type, initiator_id, chain_id, token_id)
);

-- 4. 为提现记录表添加转账模式相关字段
ALTER TABLE withdrawal_records 
ADD COLUMN IF NOT EXISTS withdrawal_mode VARCHAR(20);

ALTER TABLE withdrawal_records 
ADD COLUMN IF NOT EXISTS return_address_id UUID;

ALTER TABLE withdrawal_records 
ADD COLUMN IF NOT EXISTS initiator_address_id UUID;

ALTER TABLE withdrawal_records 
ADD COLUMN IF NOT EXISTS signature_verification_passed BOOLEAN DEFAULT false;

ALTER TABLE withdrawal_records 
ADD COLUMN IF NOT EXISTS verification_details JSONB;

-- 5. 创建索引
CREATE INDEX IF NOT EXISTS idx_enterprises_withdrawal_mode ON enterprises (withdrawal_mode);
CREATE INDEX IF NOT EXISTS idx_enterprises_auto_transfer_enabled ON enterprises (auto_transfer_enabled);

-- 用户回款地址表索引
CREATE INDEX IF NOT EXISTS idx_user_return_addresses_enterprise_id ON user_return_addresses (enterprise_id);
CREATE INDEX IF NOT EXISTS idx_user_return_addresses_uid ON user_return_addresses (uid);
CREATE INDEX IF NOT EXISTS idx_user_return_addresses_chain_token ON user_return_addresses (chain_id, token_id);
CREATE INDEX IF NOT EXISTS idx_user_return_addresses_status ON user_return_addresses (status);
CREATE INDEX IF NOT EXISTS idx_user_return_addresses_signature_verified ON user_return_addresses (signature_verified);

-- 提款发起者地址表索引
CREATE INDEX IF NOT EXISTS idx_withdrawal_initiator_addresses_enterprise_id ON withdrawal_initiator_addresses (enterprise_id);
CREATE INDEX IF NOT EXISTS idx_withdrawal_initiator_addresses_initiator ON withdrawal_initiator_addresses (initiator_type, initiator_id);
CREATE INDEX IF NOT EXISTS idx_withdrawal_initiator_addresses_chain_token ON withdrawal_initiator_addresses (chain_id, token_id);
CREATE INDEX IF NOT EXISTS idx_withdrawal_initiator_addresses_status ON withdrawal_initiator_addresses (status);
CREATE INDEX IF NOT EXISTS idx_withdrawal_initiator_addresses_signature_verified ON withdrawal_initiator_addresses (signature_verified);

-- 提现记录表索引
CREATE INDEX IF NOT EXISTS idx_withdrawal_records_withdrawal_mode ON withdrawal_records (withdrawal_mode);
CREATE INDEX IF NOT EXISTS idx_withdrawal_records_return_address_id ON withdrawal_records (return_address_id);
CREATE INDEX IF NOT EXISTS idx_withdrawal_records_initiator_address_id ON withdrawal_records (initiator_address_id);
CREATE INDEX IF NOT EXISTS idx_withdrawal_records_signature_verification_passed ON withdrawal_records (signature_verification_passed);

-- 6. 创建统计视图

-- 转账模式统计视图
CREATE OR REPLACE VIEW transfer_mode_stats AS
SELECT 
    withdrawal_mode,
    COUNT(*) as enterprise_count,
    COUNT(CASE WHEN auto_transfer_enabled = true THEN 1 END) as auto_enabled_count,
    AVG(auto_transfer_threshold) as avg_threshold,
    AVG(auto_transfer_delay_minutes) as avg_delay_minutes
FROM enterprises
WHERE withdrawal_mode IS NOT NULL
GROUP BY withdrawal_mode;

-- 用户回款地址统计视图
CREATE OR REPLACE VIEW user_return_address_stats AS
SELECT 
    enterprise_id,
    chain_id,
    token_id,
    COUNT(*) as total_addresses,
    COUNT(CASE WHEN status = 'active' THEN 1 END) as active_addresses,
    COUNT(CASE WHEN signature_verified = true THEN 1 END) as verified_addresses,
    MAX(created_at) as last_address_added
FROM user_return_addresses
GROUP BY enterprise_id, chain_id, token_id;

-- 提款发起者地址统计视图
CREATE OR REPLACE VIEW withdrawal_initiator_stats AS
SELECT 
    enterprise_id,
    initiator_type,
    chain_id,
    token_id,
    COUNT(*) as total_initiators,
    COUNT(CASE WHEN status = 'active' THEN 1 END) as active_initiators,
    COUNT(CASE WHEN signature_verified = true THEN 1 END) as verified_initiators,
    MAX(created_at) as last_initiator_added
FROM withdrawal_initiator_addresses
GROUP BY enterprise_id, initiator_type, chain_id, token_id;

-- 提现记录统计视图
CREATE OR REPLACE VIEW withdrawal_verification_stats AS
SELECT 
    enterprise_id,
    withdrawal_mode,
    DATE_TRUNC('day', created_at) as withdrawal_date,
    COUNT(*) as total_withdrawals,
    COUNT(CASE WHEN signature_verification_passed = true THEN 1 END) as verified_withdrawals,
    COUNT(CASE WHEN status = 'completed' THEN 1 END) as completed_withdrawals,
    COUNT(CASE WHEN return_address_id IS NOT NULL THEN 1 END) as auto_mode_withdrawals,
    COUNT(CASE WHEN initiator_address_id IS NOT NULL THEN 1 END) as self_service_withdrawals
FROM withdrawal_records
WHERE withdrawal_mode IS NOT NULL
GROUP BY enterprise_id, withdrawal_mode, DATE_TRUNC('day', created_at);

-- 7. 添加注释
COMMENT ON COLUMN enterprises.withdrawal_mode IS '转账模式: self_service(用户自提), auto_transfer(自动转账)';
COMMENT ON COLUMN enterprises.auto_transfer_enabled IS '是否启用自动转账';
COMMENT ON COLUMN enterprises.auto_transfer_threshold IS '自动转账阈值';
COMMENT ON COLUMN enterprises.auto_transfer_delay_minutes IS '自动转账延迟时间(分钟)';

COMMENT ON TABLE user_return_addresses IS '用户回款地址配置表（自动转账模式使用）';
COMMENT ON COLUMN user_return_addresses.return_address IS '用户回款地址';
COMMENT ON COLUMN user_return_addresses.admin_signature IS '管理员签名';
COMMENT ON COLUMN user_return_addresses.signature_verified IS '签名验证状态';

COMMENT ON TABLE withdrawal_initiator_addresses IS '提款发起者地址配置表（用户自提模式使用）';
COMMENT ON COLUMN withdrawal_initiator_addresses.initiator_type IS '发起者类型: user(用户), admin(管理员)';
COMMENT ON COLUMN withdrawal_initiator_addresses.initiator_address IS '发起者地址';
COMMENT ON COLUMN withdrawal_initiator_addresses.admin_signature IS '管理员签名';
COMMENT ON COLUMN withdrawal_initiator_addresses.signature_verified IS '签名验证状态';

COMMENT ON COLUMN withdrawal_records.withdrawal_mode IS '本次提现使用的转账模式';
COMMENT ON COLUMN withdrawal_records.return_address_id IS '关联的回款地址ID（自动转账模式）';
COMMENT ON COLUMN withdrawal_records.initiator_address_id IS '关联的发起者地址ID（用户自提模式）';
COMMENT ON COLUMN withdrawal_records.signature_verification_passed IS '签名验证是否通过';
COMMENT ON COLUMN withdrawal_records.verification_details IS '验证详情（JSON格式）';

COMMENT ON VIEW transfer_mode_stats IS '转账模式统计视图';
COMMENT ON VIEW user_return_address_stats IS '用户回款地址统计视图';
COMMENT ON VIEW withdrawal_initiator_stats IS '提款发起者地址统计视图';
COMMENT ON VIEW withdrawal_verification_stats IS '提现验证统计视图';

-- 8. 更新现有数据的默认值（可选）
-- UPDATE enterprises SET withdrawal_mode = 'self_service' WHERE withdrawal_mode IS NULL;

-- 迁移完成提示
SELECT 'Transfer modes with signature verification migration completed successfully' as status;
