# 🏢 企业创建和管理指南

## 📋 概述

本指南详细说明了如何在Paymaster SaaS系统中创建和管理企业账户。

## 🚀 企业创建流程

### 1. 企业注册申请

**接口**: `POST /api/external/enterprise/register`

**说明**: 这是一个**公开接口**，无需认证，B端用户可以直接申请注册企业账户。

**请求参数**:
```json
{
  "name": "示例科技有限公司",
  "contactEmail": "admin@example.com",
  "contactPhone": "+86-138-0000-0000",
  "businessLicense": "91310000123456789X",
  "description": "专注于区块链支付解决方案",
  "supportedChains": ["60", "714", "195"],
  "webhookUrl": "https://api.example.com/webhook/paymaster"
}
```

**响应示例**:
```json
{
  "success": true,
  "data": {
    "enterpriseId": "550e8400-e29b-41d4-a716-446655440000",
    "applicationStatus": "pending",
    "apiKey": "ak_1234567890abcdef1234567890abcdef12345678",
    "apiSecret": "as_abcdef***************",
    "systemPublicKey": "-----BEGIN PUBLIC KEY-----\nMIIBIjAN...",
    "message": "企业注册申请已提交，请等待审核。审核通过后系统将自动部署区块链基础设施。",
    "estimatedReviewTime": "1-3个工作日"
  },
  "message": "企业注册申请提交成功",
  "timestamp": 1703123456789
}
```

**重要说明**:
- ✅ **立即获得API凭证**: 申请提交后立即返回API Key和API Secret
- ⚠️ **妥善保管凭证**: API Secret只显示前8位，请完整记录返回的凭证
- 📋 **等待审核**: 企业状态为`pending`，需要等待SaaS管理员审核
- 🔑 **系统公钥**: 用于验证Webhook通知签名

### 2. 查询申请状态

**接口**: `GET /api/external/enterprise/status/{enterpriseId}`

**说明**: 公开接口，可以随时查询企业申请的审核状态。

**响应示例**:
```json
{
  "success": true,
  "data": {
    "enterpriseId": "550e8400-e29b-41d4-a716-446655440000",
    "name": "示例科技有限公司",
    "applicationStatus": "pending",
    "status": "inactive",
    "apiKey": "ak_12345***************",
    "appliedAt": "2024-12-20T10:00:00Z",
    "nextSteps": "申请审核中，请耐心等待"
  },
  "message": "查询成功",
  "timestamp": 1703123456789
}
```

**状态说明**:
- `pending` - 申请审核中
- `approved` - 审核通过，企业已激活
- `rejected` - 申请被拒绝

## 🔧 SaaS管理员操作

### 1. 查询所有企业申请

**接口**: `GET /api/external/admin/enterprises`

**参数**:
- `status` - 过滤企业状态
- `applicationStatus` - 过滤申请状态
- `page` - 页码
- `pageSize` - 每页数量

### 2. 审核企业申请

**接口**: `POST /api/external/admin/enterprise/{enterpriseId}/approve`

**请求参数**:
```json
{
  "approved": true,
  "reason": "企业资质审核通过，符合平台要求",
  "supportedChains": ["60", "714", "195"]
}
```

**审核通过后自动执行**:
1. ✅ 企业状态变更为`active`
2. 🚀 **自动部署区块链基础设施**:
   - 在指定链上部署Enterprise合约
   - 配置收款池和提现池地址
   - 初始化合约操作员权限
3. 📧 系统记录审核结果和时间

## 🏗️ 区块链基础设施部署

### 自动部署内容

审核通过后，系统会为企业自动部署以下基础设施：

#### 1. Enterprise收集合约
- **部署链**: 企业选择的所有支持链
- **合约功能**: 
  - 资金自动归集
  - 收款池管理
  - 提现池管理
  - 操作员权限控制

#### 2. 地址池初始化
- **收款池地址**: 用于归集所有用户钱包资产
- **提现池地址**: 用于企业资金中转和提现
- **管理权限**: 企业专属的操作员地址

#### 3. 系统配置
- **RSA密钥对**: 企业专属的系统签名密钥
- **Webhook配置**: 回调通知设置
- **安全配置**: 双重签名验证机制

## 📱 企业管理功能

### 1. 更新企业信息

**接口**: `PUT /api/external/enterprise/update`

**认证**: 需要API Key认证

**请求参数**:
```json
{
  "name": "新的企业名称",
  "contactEmail": "new-admin@example.com",
  "description": "更新后的企业描述",
  "webhookUrl": "https://new-api.example.com/webhook"
}
```

### 2. 重新生成API凭证

**接口**: `POST /api/external/enterprise/regenerate-credentials`

**认证**: 需要API Key认证

**说明**: 
- 🔄 立即生成新的API Key和API Secret
- ⚠️ 旧凭证立即失效
- 📝 需要更新所有使用旧凭证的系统

## 🔐 安全最佳实践

### 1. API凭证管理
- ✅ **安全存储**: 将API Secret存储在环境变量或密钥管理系统中
- ❌ **禁止硬编码**: 不要在代码中直接写入API凭证
- 🔄 **定期轮换**: 建议定期更换API凭证
- 📊 **访问监控**: 监控API调用日志，及时发现异常

### 2. RSA密钥管理
- 🔑 **B端用户密钥对**: 企业自行生成，私钥自行保管
- 🏢 **系统密钥对**: 系统自动生成，用于Webhook签名
- 📁 **密钥存储**: 使用安全的密钥管理服务
- 🔒 **权限控制**: 严格控制密钥访问权限

### 3. Webhook安全
- 🔐 **签名验证**: 必须验证所有Webhook通知的签名
- 🕐 **时间戳检查**: 验证通知时间戳的有效性
- 🔄 **幂等性处理**: 使用uuid字段进行去重处理
- 📝 **日志记录**: 完整记录所有通知处理日志

## 🚨 常见问题解决

### 1. 企业申请被拒绝
**原因**: 通常是企业资质不符合平台要求
**解决**: 
- 检查企业信息是否完整准确
- 确认营业执照等资质文件
- 联系平台管理员了解具体拒绝原因
- 修正问题后重新提交申请

### 2. API认证失败
**原因**: API Key无效或企业状态异常
**解决**:
- 确认API Key是否正确
- 检查企业审核状态
- 验证签名计算是否正确
- 确认时间戳和nonce参数

### 3. 区块链合约部署失败
**原因**: 网络问题或配置错误
**解决**:
- 联系平台技术支持
- 检查支持的区块链网络
- 确认网络连接状态
- 重新触发合约部署

## 📞 技术支持

如果在企业创建或管理过程中遇到问题，请联系：

- 📧 **技术支持邮箱**: support@paymaster.com
- 📱 **技术支持热线**: +86-400-xxx-xxxx
- 💬 **在线客服**: https://support.paymaster.com
- 📚 **开发文档**: https://docs.paymaster.com

---

**最后更新**: 2025年1月21日
**文档版本**: v1.0.0
