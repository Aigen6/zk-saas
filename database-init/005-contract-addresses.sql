-- 合约地址配置数据
-- 表结构由 Sequelize 自动创建和同步
-- 执行时间: 2025-01-21
-- 注意：字段名使用驼峰命名，匹配 Sequelize 模型

-- 插入全局合约配置（BSC主网测试配置）
INSERT INTO "GlobalContract" (
    "chainId", "contractType", "contractAddress", "deployedAt", version, status
) VALUES 
-- BSC主网的全局Wallet Factory合约
('714', 'wallet_factory', '0x664a65Ed150F3E67b8d1E06b523435700886A940', '2025-09-06T00:00:00Z', '1.0.0-testnet', 'active')

ON CONFLICT DO NOTHING;

-- 插入测试企业的合约配置
INSERT INTO "EnterpriseContract" (
    "enterpriseId", "chainId", "walletFactory", "collectorContract", "treasuryContract",
    "operatorAddress", "operatorPrivateKey", "deployedAt", status
) VALUES 
-- 测试企业在BSC主网的配置
(
    'c9f830ca-4d81-446f-8fb1-79c5a4abd537',  -- 测试企业ID
    '714',  -- BSC主网
    '0x664a65Ed150F3E67b8d1E06b523435700886A940',  -- Wallet Factory地址
    '0x0000000000000000000000000000000000000000',  -- 待部署的Collector合约地址
    '0x0000000000000000000000000000000000000000',  -- 待部署的Treasury合约地址
    '0x0000000000000000000000000000000000000000',  -- 待配置的操作员地址
    'encrypted_private_key_placeholder',  -- 加密的操作员私钥
    '2025-09-06T00:00:00Z',
    'active'
)
ON CONFLICT ("enterpriseId", "chainId") DO NOTHING;