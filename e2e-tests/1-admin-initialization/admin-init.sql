-- 管理员账户初始化SQL
INSERT INTO admin_users (id, username, password_hash, email, role, status, login_count, created_at, updated_at) VALUES
('67f197c8-4914-495b-8fe5-c6760bde1372', 'super_admin', '$2a$10$AhrnfQnPrDKtO1yL9zY.MeLkUgX/p6qI88V7r1z1M.gavVoQm.Z2S', 'admin@paymaster.com', 'super_admin', 'active', 0, '2025-09-04T12:32:44.282Z', '2025-09-04T12:32:44.283Z'),
('e55f472f-3d5d-4d06-aeac-96937b34d021', 'address_approver', '$2a$10$nZdXKzO3iXLlLnMxIFZvfOEoQTe6a9Yx9TOLaoEgAkwymVpE.7Xwq', 'approver@paymaster.com', 'address_approver', 'active', 0, '2025-09-04T12:32:44.335Z', '2025-09-04T12:32:44.335Z'),
('7b3f0fea-9451-498f-8590-634974e07a5b', 'read_only_admin', '$2a$10$ysuMHsS7X1wxhxkzRN4vo.txbgxa4rcTBFi6LEVtQbz84/egpKlaq', 'readonly@paymaster.com', 'read_only_admin', 'active', 0, '2025-09-04T12:32:44.387Z', '2025-09-04T12:32:44.387Z');

-- 设置创建者关系
UPDATE admin_users SET created_by = '67f197c8-4914-495b-8fe5-c6760bde1372' WHERE role != 'super_admin';