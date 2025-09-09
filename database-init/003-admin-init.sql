-- 管理员账户初始化SQL
-- 注意：字段名使用驼峰命名，匹配 Sequelize 模型

INSERT INTO "AdminUser" (
    id, username, "passwordHash", email, role, status, "loginCount", "createdAt", "updatedAt"
) VALUES
('2dcf0ce2-ddac-4848-8986-99144fa036aa', 'super_admin', '$2a$10$Z8Jqd58IyFn081aY.RXIRu9wo9Edu4VpJf1W8qx8BrF9RPYGpZJbi', 'admin@paymaster.com', 'super_admin', 'active', 0, '2025-09-06T03:47:41.849Z', '2025-09-06T03:47:41.851Z'),
('c639b039-f607-4ed7-be00-cd752aa6d9cd', 'address_approver', '$2a$10$r0Uj7oY1K5ZQmn1GBf1jPOYZhOrkyCIROGbmHeAkEr5JrTCMb1aVq', 'approver@paymaster.com', 'address_approver', 'active', 0, '2025-09-06T03:47:41.907Z', '2025-09-06T03:47:41.907Z'),
('1aecde14-3145-4918-9bb7-17c6c2c4204e', 'read_only_admin', '$2a$10$saLifDWvV3VxTeH.imHyx.Gi5VPisiIkFmP4FBN6fh9dbnpky96Oi', 'readonly@paymaster.com', 'read_only_admin', 'active', 0, '2025-09-06T03:47:41.963Z', '2025-09-06T03:47:41.963Z')

ON CONFLICT (id) DO NOTHING;

-- 设置创建者关系
UPDATE "AdminUser" SET "createdBy" = '2dcf0ce2-ddac-4848-8986-99144fa036aa' WHERE role != 'super_admin';