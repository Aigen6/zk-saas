# 安全地址配置使用指南

## 概述

安全地址配置系统为收款和出款地址提供双重签名验证机制，确保只有经过B端用户和系统管理员双重确认的地址才能用于转账操作。

## 核心功能

### 1. 双重签名验证
- **B端用户签名**: 使用企业上传的公钥验证
- **系统管理员签名**: 使用系统生成的管理员密钥验证
- **图片备注**: 支持附加图片说明（URL或base64格式）

### 2. 转账前安全检查
- 所有转账操作都会先检查目标地址是否需要安全验证
- 只有签名验证通过的地址才会执行实际转账
- 验证失败的转账会被跳过，但会记录详细日志

## API接口使用示例

### 4.1 创建安全地址配置

```bash
POST /api/external/secure-address/create
Content-Type: application/json
x-paymaster-apikey: your_api_key
x-paymaster-timestamp: 1640995200000
x-paymaster-nonce: random_nonce
x-paymaster-signature: your_signature

{
  "addressType": "withdrawal",
  "chainId": "60",
  "tokenId": "0x01",
  "address": "0x742d35Cc6634C0532925a3b8D4004C4E5B9C2222",
  "description": "企业主要提现地址",
  "imageRemark": "data:image/png;base64,iVBORw0KGgoAAAANSU...",
  "clientSignature": "client_rsa_signature_here",
  "clientPublicKey": "-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhkiG9w0B...",
  "adminSignature": "admin_rsa_signature_here", 
  "adminPublicKey": "-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhkiG9w0B...",
  "adminOperatorId": "admin_001",
  "timestamp": 1640995200000
}
```

### 4.2 获取安全地址配置列表

```bash
GET /api/external/secure-address/list?addressType=withdrawal&chainId=60&status=active&page=1&pageSize=20
```

### 4.3 生成签名数据模板

```bash
POST /api/external/secure-address/generate-signature-template
{
  "addressType": "withdrawal",
  "chainId": "60", 
  "tokenId": "0x01",
  "address": "0x742d35Cc6634C0532925a3b8D4004C4E5B9C2222",
  "description": "企业主要提现地址"
}
```

**响应示例:**
```json
{
  "success": true,
  "data": {
    "signatureData": "{\"address\":\"0x742d35Cc...\",\"addressType\":\"withdrawal\",\"chainId\":\"60\",\"description\":\"企业主要提现地址\",\"enterpriseId\":\"uuid\",\"timestamp\":1640995200000,\"tokenId\":\"0x01\"}",
    "timestamp": 1640995200000,
    "enterpriseId": "enterprise-uuid",
    "instructions": {
      "client": "请使用您的私钥对 signatureData 进行 RSA 签名",
      "admin": "请管理员使用系统私钥对 signatureData 进行 RSA 签名", 
      "note": "签名数据有效期为30分钟，请及时完成签名和提交"
    }
  }
}
```

### 4.4 执行安全提现转账

```bash
POST /api/external/withdrawal/execute/withdrawal-uuid
```

**响应示例:**
```json
{
  "success": true,
  "data": {
    "withdrawalId": "withdrawal-uuid",
    "verified": true,
    "executed": true,
    "txHash": "0xabc123...",
    "verificationRecordId": "verification-uuid",
    "status": 2,
    "message": "提现执行成功"
  }
}
```

## 签名生成示例

### B端用户签名（Node.js）

```javascript
const crypto = require('crypto');

function generateClientSignature(signatureData, privateKey) {
  const sign = crypto.createSign('RSA-SHA256');
  sign.update(signatureData);
  sign.end();
  
  const signature = sign.sign(privateKey, 'base64');
  return signature;
}

// 使用示例
const signatureData = '{"address":"0x742d35Cc...","addressType":"withdrawal",...}';
const clientPrivateKey = '-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG...';
const clientSignature = generateClientSignature(signatureData, clientPrivateKey);
```

### 系统管理员签名（Node.js）

```javascript
function generateAdminSignature(signatureData, adminPrivateKey) {
  const sign = crypto.createSign('RSA-SHA256');
  sign.update(signatureData);
  sign.end();
  
  const signature = sign.sign(adminPrivateKey, 'base64');
  return signature;
}

// 使用示例
const adminPrivateKey = '-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG...';
const adminSignature = generateAdminSignature(signatureData, adminPrivateKey);
```

## 数据库表结构

### secure_address_configs 表
- 存储安全地址配置
- 包含双重签名信息
- 支持状态管理和使用统计

### transfer_verification_records 表  
- 记录每次转账的验证过程
- 追踪验证结果和转账执行状态
- 便于审计和问题排查

## 安全特性

1. **时间窗口验证**: 签名有效期30分钟，防止重放攻击
2. **双重确认**: 必须同时通过B端和管理员签名验证
3. **状态管理**: 支持地址配置的激活/暂停/撤销
4. **审计跟踪**: 完整记录所有验证和转账操作
5. **自动跳过**: 验证失败的转账会被自动跳过，不会执行

## 工作流程

1. **配置阶段**:
   - B端用户生成地址配置请求
   - B端用户使用私钥对配置数据进行签名
   - 系统管理员审核并使用管理员密钥签名
   - 提交完整的双重签名配置

2. **验证阶段**:
   - 系统验证两个签名的有效性
   - 检查签名时间戳是否在有效期内
   - 更新地址配置状态为"active"

3. **使用阶段**:
   - 转账前自动查找匹配的安全地址配置
   - 验证签名有效性
   - 根据验证结果决定是否执行转账
   - 记录完整的验证和执行过程

这种设计确保了转账操作的安全性，同时保持了良好的可追溯性和审计能力。
