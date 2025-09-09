-- 种子数据插入脚本
-- 执行时间: 2025-01-21
-- 注意：字段名使用驼峰命名，匹配 Sequelize 模型

-- 插入测试企业数据（使用您在记忆中的企业信息）
INSERT INTO enterprises (
    id, name, "apiKey", "apiSecret", 
    "webhookEvents", "webhookRetryCount", "webhookTimeout", status
) VALUES (
    'c9f830ca-4d81-446f-8fb1-79c5a4abd537',
    '测试企业',
    'ak_e6cb101bb435dc6e3f209ad3d650afb176425175caaeaf70eb1cbd8ab9dff543',
    'test_secret_123456',
    ARRAY['deposit_received', 'withdrawal_completed', 'transfer_completed'],
    3,
    30000,
    'active'
) ON CONFLICT ("apiKey") DO NOTHING;

-- 插入测试用户钱包地址（使用您在记忆中的地址信息）
INSERT INTO user_wallets (
    "enterpriseId", uid, "chainId", "tokenId", address, "privateKey", "publicKey", balance
) VALUES 
-- 单个用户地址
('c9f830ca-4d81-446f-8fb1-79c5a4abd537', 'exampleuser001', '714', '0x01', '0xE148b14a5F6f432fe0F0fB3C28905180B20eeC54', 'encrypted_private_key_placeholder', 'public_key_placeholder', '0'),

-- 批量生成地址
('c9f830ca-4d81-446f-8fb1-79c5a4abd537', 'batchuser001', '714', '0x01', '0x384a9e45f8ECE30bF51b910Db3B529B1529bdC08', 'encrypted_private_key_placeholder', 'public_key_placeholder', '0'),
('c9f830ca-4d81-446f-8fb1-79c5a4abd537', 'batchuser002', '714', '0x01', '0xd688167FaD40397a05F2209532Ee4dBe89471C41', 'encrypted_private_key_placeholder', 'public_key_placeholder', '0'),
('c9f830ca-4d81-446f-8fb1-79c5a4abd537', 'batchuser003', '714', '0x01', '0x18cF5586590a205C471D20Db7a9C93b654f488aD', 'encrypted_private_key_placeholder', 'public_key_placeholder', '0'),
('c9f830ca-4d81-446f-8fb1-79c5a4abd537', 'batchuser004', '714', '0x01', '0xAf7D6Aae92b0c71a93aff4FA667128d80097E8aC', 'encrypted_private_key_placeholder', 'public_key_placeholder', '0'),
('c9f830ca-4d81-446f-8fb1-79c5a4abd537', 'batchuser005', '714', '0x01', '0xCdCaE1136CA089778998231c9cc587873652B21b', 'encrypted_private_key_placeholder', 'public_key_placeholder', '0'),

-- 多链地址（BSC主网-BNB和USDT使用相同地址）
('c9f830ca-4d81-446f-8fb1-79c5a4abd537', 'multichainuser001', '714', '0x00', '0xA5Ec31A34178929a070056A180191ef8D08cafb4', 'encrypted_private_key_placeholder', 'public_key_placeholder', '0'),
('c9f830ca-4d81-446f-8fb1-79c5a4abd537', 'multichainuser001', '714', '0x01', '0xA5Ec31A34178929a070056A180191ef8D08cafb4', 'encrypted_private_key_placeholder', 'public_key_placeholder', '0')

ON CONFLICT DO NOTHING;

-- 注意：transfer_orders 表由 Sequelize 模型创建，字段名为驼峰格式
-- 如果需要插入转账记录，请使用正确的表名和字段名
-- INSERT INTO transfer_orders (...) VALUES (...);