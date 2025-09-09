# Paymaster 隐私收付款系统 - 应用接口文档

版本：1.0.0
联系方式：support@paymaster.com
许可证：MIT

## 概述

本文档定义了Paymaster隐私收付款系统为B端用户提供的API接口，包括充值地址生成、提现申请和提现状态查询功能。

## Token小数位统一规范

**重要说明**：为了保证跨链资产处理的一致性，本系统采用统一的18位小数精度标准：

- **统一精度**：所有Token在本系统中均使用18位小数精度进行配置和计算
- **自动转换**：系统会自动处理不同区块链上Token的原生小数位差异
- **示例说明**：
  - TRON USDT原生精度为6位小数
  - 在本系统中统一按18位小数处理
  - 1 USDT = 1000000000000000000（18个0）
  - 系统内部自动转换为TRON网络的6位小数格式

**转换示例**：

```
系统内部金额: 1000000000000000000 (1 USDT，18位小数)
↓ 系统自动转换
TRON网络金额: 1000000 (1 USDT，6位小数)

系统内部金额: 500000000000000000 (0.5 USDT，18位小数)  
↓ 系统自动转换
TRON网络金额: 500000 (0.5 USDT，6位小数)
```

**优势**：

- 跨链金额计算一致性
- 避免精度丢失
- 简化B端用户集成复杂度
- 统一的接口参数格式

## 代币配置管理

**配置位置**：系统在 `src/config/index.ts` 中统一管理所有链的代币配置

**配置结构**：

```typescript
tokens: {
  bscTestnet: {
    '0x337610d27c682e347c9cd60bd4b3b107c9d34ddd': {
      symbol: 'USDT',
      decimals: 18,  // BSC测试网USDT使用18位小数
      contractAddress: '0x337610d27c682E347C9cD60BD4b3b107C9d34dDd',
      name: 'Tether USD (BSC Testnet)'
    }
  },
  ethereum: {
    '0xdac17f958d2ee523a2206206994597c13d831ec7': {
      symbol: 'USDT',
      decimals: 6,   // 以太坊USDT实际是6位小数
      contractAddress: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
      name: 'Tether USD (Ethereum)'
    }
  }
}
```

**转换机制**：

- **事件监听时转换**：NATS事件处理时自动调用 `normalizeToWei()` 函数
- **统一输出**：所有Webhook通知中的 `amount` 字段均为18位小数wei值
- **自动识别**：系统根据代币合约地址和链ID自动识别实际小数位数并转换

## Webhook通知概述

系统通过Webhook向企业后端实时推送两种类型的事件通知：

### 通知类型

- **充值通知 (deposit)**: 用户向专属钱包地址转账时发送（普通充值）
- **订单支付通知 (order_payment)**: 用户完成订单支付时发送（充值匹配到待支付订单）

### 核心特性

- **实时推送**: 区块链事件确认后立即推送
- **自动匹配**: 系统自动识别充值是否匹配待支付订单
- **统一格式**: 所有金额字段均为18位小数wei值
- **去重保证**: 使用 `txHash` 字段确保同一交易不重复通知
- **简化数据**: 只包含企业业务相关的数据，排除内部数据库字段

### 请求格式

```http
POST /your/webhook/endpoint
Content-Type: application/json
X-ZKPay-Event: deposit | order_payment
X-ZKPay-Timestamp: 2024-12-20T10:15:00.000Z
X-ZKPay-Enterprise: enterprise_id

{
  "eventType": "deposit",
  "timestamp": "2024-12-20T10:15:00.000Z",
  "data": { ... }
}
```

### 响应要求

企业Webhook端点必须返回HTTP 200状态码，表示通知处理成功。

## 服务端点

- **本地开发环境**: `http://localhost:3000/api`
- **生产环境**: `https://payment.zkpay.network/api`
- **Swagger文档**: `/api/docs`
- **健康检查**: `/api/health`
- **系统信息**: `/api/info`

## 认证方式

### B端用户接口认证

所有B端用户接口都需要在请求头中包含API密钥：

```http
X-Paymaster-ApiKey: your_api_key_here
```

**获取API凭证**：

- B端用户通过企业注册接口获得API KEY和API Secret
- API KEY用于接口认证
- API Secret用于数字签名计算

**获取API凭证方式**：
1. 运行企业注册接口获得正式凭证
2. 查看 `.enterprise-state.json` 文件获取已注册的凭证

### 管理端接口认证

管理端接口需要管理员权限认证：

```http
X-ADMIN-TOKEN: your_admin_token_here
X-ADMIN-ROLE: your_admin_role
```

**管理员权限体系**：

- **超级管理员 (super_admin)**: 拥有所有权限
- **地址审批员 (address_approver)**: 可以审批收款地址配置
- **只读管理员 (read_only_admin)**: 只能查询，不能执行操作

**管理员Token获取**：

- 管理员Token由系统内部颁发，具有时效性
- 需要定期刷新Token以维持访问权限
- Token包含角色信息和权限范围

**权限详细说明**：

| 角色             | 权限范围     | 具体权限                                                     |
| ---------------- | ------------ | ------------------------------------------------------------ |
| super_admin      | 所有管理权限 | 查询待签名地址、设置地址签名、查看所有企业信息、系统配置管理 |
| address_approver | 地址审批权限 | 查询待签名地址、设置地址签名                                 |
| read_only_admin  | 只读权限     | 查询待签名地址（只读）                                       |

**认证流程**：

1. 管理员使用用户名/密码登录管理端
2. 系统验证身份后颁发JWT Token
3. Token包含角色信息和过期时间
4. 每次API请求都需要携带有效Token
5. 系统验证Token有效性和权限范围

## 接口安全机制

### API密钥认证

- 所有外部接口调用都需要在请求头中包含有效的API密钥
- API密钥与企业账户绑定，确保数据隔离和安全访问
- 系统会验证API密钥的有效性和企业账户状态

### 数据签名验证（必需）

为了增强安全性，所有外部接口调用都需要进行数字签名验证：

#### 签名字段要求

- **时间戳（timestamp）**：每次请求必须携带，单位为毫秒，防止重放攻击
- **随机数（nonce）**：每次请求必须携带，为随机字符串（建议16位及以上），在一段时间内（默认5分钟）不能重复使用，防止重放攻击
- **签名（signature）**：每次请求必须携带，签名内容为本次请求的所有参数（含timestamp和nonce）及API Key，按约定顺序拼接后，使用B端用户自行生成的RSA2048私钥进行签名，签名结果Base64编码

#### RSA密钥管理

**B端用户密钥对**：

- B端用户需要自行生成RSA2048公私钥对
- 将公钥通过管理系统上传到Paymaster系统中
- 私钥由B端用户自行保管，用于请求签名
- Paymaster系统使用B端用户上传的公钥验证请求签名

**系统密钥对**：

- Paymaster系统为每个企业生成RSA2048公私钥对
- 系统公钥提供给B端用户，用于验证Paymaster系统的回调通知签名
- 系统私钥由Paymaster系统保管，用于回调通知签名

#### 签名计算方法

1. 客户端将所有请求参数（含timestamp、nonce、API Key、API Secret）按字典序排序，拼接为 `key1=value1&key2=value2...`格式的字符串
2. 使用B端用户自行生成的RSA2048私钥对该字符串进行SHA256摘要后签名，得到签名字符串
3. 签名结果进行Base64编码，放入HTTP Header中（名称：`X-PAYMASTER-SIGNATURE`）

**注意**：API Secret参与签名计算但不在HTTP请求中传输，仅用于生成签名

#### 服务端验签流程

1. 服务端收到请求后，首先校验API Key、timestamp、nonce的存在性和有效性（如时间戳与当前时间差不得超过5分钟，nonce需做幂等校验防止重放）
2. 从 `enterprise_security`表中查找对应企业的API Secret和公钥（`api_secret`和 `public_key`字段）
3. 按照约定顺序拼接收到的参数（含API Key、API Secret），生成待验签字符串
4. 使用企业上传的公钥对签名进行验签，验签通过则继续处理业务，否则返回签名错误
5. 验签通过后，将nonce记录到Redis中，防止重复使用

#### 签名计算示例

假设请求参数如下：

- API Key: `test_api_key`
- API Secret: `test_api_secret`
- timestamp: `1703123456789`
- nonce: `3f8e2a1b9c4d7e6f`
- 业务参数: `{"uid": "e2etestuser001", "tokenId": "0x01"}`

**步骤1：参数排序拼接**

```
apiKey=test_api_key&apiSecret=test_api_secret&nonce=3f8e2a1b9c4d7e6f&timestamp=1703123456789&tokenId=0x01&uid=user123
```

**步骤2：RSA-SHA256签名**
使用B端用户RSA私钥对上述字符串进行SHA256摘要后签名

**步骤3：Base64编码**
将签名结果进行Base64编码得到最终签名

#### 请求Header示例

```http
X-Paymaster-ApiKey: ak_e6cb101bb435dc6e3f209ad3d650afb176425175caaeaf70eb1cbd8ab9dff543
X-Paymaster-Timestamp: 1703123456789
X-Paymaster-Nonce: 3f8e2a1b9c4d7e6f
X-Paymaster-Signature: base64-encoded-signature-string
Content-Type: application/json
```

**重要提醒**：API Secret只参与签名计算，不在HTTP请求中传输

## 外部通知接口

Paymaster系统会在特定事件发生时主动调用B端系统的webhook接口进行通知：

**通知类型**：

- **充值通知**：当用户向专属钱包地址转账时发送
- **提现通知**：当用户提现处理完成时发送
- **归集通知**：当系统自动归集用户钱包资产时发送
- **订单支付通知**：当用户完成订单支付时发送

**通知特性**：

- **基于UID**: 系统根据钱包地址自动识别对应的UID
- **实时性**: 检测到转账后立即发送通知
- **隐私保护**: 通知中不包含敏感的钱包地址信息

**示例通知URL**：

```
https://api.executevip.cc/api/notice/ExecuteNotice
```

### 通知安全机制

#### 数据加密传输

为保护通知数据的机密性，Paymaster系统采用AES-256-CBC加密算法：

**加密流程**：

1. 使用企业API密钥的SHA256哈希值作为AES加密密钥
2. 生成16字节随机初始向量(IV)
3. 对通知数据进行AES加密
4. 加密结果格式：`Base64(IV):Base64(EncryptedData)`

**解密流程**（B端用户系统需要实现）：

1. 分离IV和加密数据
2. 使用相同的API密钥生成解密密钥
3. 使用AES-256-CBC算法解密数据

#### 数字签名验证

系统使用自己生成的RSA私钥对通知进行数字签名，确保数据完整性和来源可靠性：

**签名流程**：

1. 构建签名字符串：`data=加密数据&nonce=随机数&timestamp=时间戳`
2. 使用系统为企业生成的RSA私钥进行SHA256签名
3. 签名结果Base64编码后放入请求头

**验证流程**（B端用户系统需要实现）：

1. 提取请求头中的签名信息
2. 使用系统提供的公钥验证RSA-SHA256签名
3. 验证时间戳有效性（建议5分钟内）
4. 验证通过后解密数据

**通知请求格式**：

```http
POST /your/webhook/endpoint
Content-Type: application/json
X-Paymaster-Timestamp: 1640995200000
X-Paymaster-Nonce: abc123def456ghi789
X-Paymaster-Signature: Base64EncodedSignature

{
  "data": "base64EncodedIV:base64EncodedEncryptedData"
}
```

**原始通知数据格式**（解密后）：

### 1. 充值通知 (deposit)

当用户向专属钱包地址转账时发送：

```json
{
  "eventType": "deposit",
  "timestamp": "2024-12-20T10:15:00.000Z",
  "data": {
    "uid": "e2etestuser001",
    "txHash": "0xabc123def456ghi789jkl012mno345pqr678stu901vwx234yzab567cdef890",
    "tokenSymbol": "BNB",
    "chainId": "97",
    "amount": "50000000000000000",
    "fromAddress": "0x9876543210987654321098765432109876543210",
    "userWalletAddress": "0x1234567890123456789012345678901234567890",
    "confirmations": 12,
    "confirmedAt": "2024-12-20T10:15:00.000Z"
  }
}
```

**字段说明**：

- `uid`: 用户唯一标识符
- `txHash`: 区块链交易哈希，可用于去重和验证
- `tokenSymbol`: 代币符号（USDT/USDC/BNB等）
- `chainId`: 链ID（97=BSC测试网，56=BSC主网，1=以太坊等）
- `amount`: 金额，统一18位小数wei值
- `fromAddress`: 付款方地址
- `userWalletAddress`: 用户专属钱包地址
- `confirmations`: 当前确认数
- `confirmedAt`: 确认时间

### 2. 订单支付通知 (order_payment)

当用户完成订单支付时发送（充值金额匹配到待支付订单）：

```json
{
  "eventType": "order_payment", 
  "timestamp": "2024-12-20T10:15:00.000Z",
  "data": {
    "orderNo": "ORDER_20241220_001",
    "expectedAmount": "50000000000000000",
    "actualAmount": "50000000000000000",
    "paidAt": "2024-12-20T10:15:00.000Z",
    "uid": "user12345",
    "txHash": "0xabc123def456ghi789jkl012mno345pqr678stu901vwx234yzab567cdef890",
    "tokenSymbol": "USDT",
    "chainId": "97",
    "fromAddress": "0x9876543210987654321098765432109876543210",
    "userWalletAddress": "0x1234567890123456789012345678901234567890",
    "confirmations": 12,
    "confirmedAt": "2024-12-20T10:15:00.000Z"
  }
}
```

**字段说明**：

- `orderNo`: 企业自定义订单号
- `expectedAmount`: 订单要求的支付金额（wei值）
- `actualAmount`: 实际收到的支付金额（wei值）
- `paidAt`: 支付完成时间
- 其他字段与充值通知相同

**通知类型说明**：

- **deposit**: 用户向专属钱包地址转账（普通充值）
- **order_payment**: 用户完成订单支付（充值匹配到待支付订单）

**重要特性**：

- 所有金额字段均为18位小数wei值，无论代币在原生链上的实际小数位数
- 使用 `txHash` 字段进行去重，避免重复处理同一交易
- 系统自动识别充值是否匹配待支付订单，发送对应类型的通知

**响应格式**：
B端用户需要返回包含error字段的JSON格式响应：

```json
{
  "error": ""
}
```

- 如果error字段为空或不存在，视为处理成功
- 如果error字段不为空，系统会重试发送通知

---

# Webhook通知详细说明

## 通知机制概述

系统通过Webhook向企业后端推送各种事件通知，所有通知都经过加密和数字签名处理，确保数据安全和完整性。

## 通知安全流程

### 1. 数据加密

- 使用AES-256-CBC算法加密通知数据
- 加密密钥：企业API密钥的SHA256哈希值
- 随机生成16字节初始向量(IV)
- 加密结果格式：`Base64(IV):Base64(EncryptedData)`

### 2. 数字签名

- 使用系统RSA私钥对通知进行SHA256签名
- 签名字符串：`data=加密数据&nonce=随机数&timestamp=时间戳`
- 签名结果Base64编码后放入请求头

### 3. 请求格式

```http
POST /your/webhook/endpoint
Content-Type: application/json
X-Paymaster-Timestamp: 1640995200000
X-Paymaster-Nonce: abc123def456ghi789
X-Paymaster-Signature: Base64EncodedSignature

{
  "data": "base64EncodedIV:base64EncodedEncryptedData"
}
```

## 通知数据结构详解

### 基础字段说明

所有通知都包含以下基础字段：

| 字段名    | 类型    | 必填 | 说明                                                                                    |
| --------- | ------- | ---- | --------------------------------------------------------------------------------------- |
| uid       | string  | ✓   | 用户唯一标识符                                                                          |
| type      | string  | ✓   | 通知类型：deposit/withdraw/collection/order_payment                                     |
| amount    | string  | ✓   | 金额（18位小数精度），所有通证统一使用18位小数格式，如"1000000000000000000"表示1个Token |
| tokenId   | string  | ✓   | 通证标识符：0x01(USDT)/0x02(USDC)/0x03(WETH)/0x04(wBTC)                                 |
| uuid      | string  | ✓   | 事件唯一标识符（哈希值），B端用户可用此字段进行去重处理，防止重复处理同一事件           |
| chainId   | string  | ✓   | 区块链网络ID（SLIP44标准）                                                              |
| timestamp | integer | ✓   | 事件发生时间戳（毫秒）                                                                  |

## 各类通知详细说明

**重要提醒**：所有Webhook通知中的 `amount`字段均采用18位小数精度格式，无论Token在原生区块链上的实际小数位是多少：

- **USDT**: 无论在TRON(6位)、Ethereum(6位)还是BSC(18位)网络，通知中都使用18位小数
- **USDC**: 无论在哪个网络，通知中都使用18位小数
- **WETH**: 通知中使用18位小数
- **wBTC**: 无论原生8位小数，通知中都使用18位小数

**示例**：

- 1 BNB = `"amount": "1000000000000000000"`
- 0.05 BNB = `"amount": "50000000000000000"`
- 100 USDT = `"amount": "100000000000000000000"`

### 1. 充值通知 (deposit)

**触发条件**：用户向专属钱包地址转账时发送（普通充值，未匹配到订单）

**通知数据**：

```json
{
  "eventType": "deposit",
  "timestamp": "2024-12-20T10:15:00.000Z",
  "data": {
    "uid": "user12345",
    "txHash": "0xabc123def456ghi789jkl012mno345pqr678stu901vwx234yzab567cdef890",
    "tokenSymbol": "USDT",
    "chainId": "97",
    "amount": "10000000000000000000",
    "fromAddress": "0x9876543210987654321098765432109876543210",
    "userWalletAddress": "0x1234567890123456789012345678901234567890",
    "confirmations": 12,
    "confirmedAt": "2024-12-20T10:15:00.000Z"
  }
}
```

**字段说明**：

- `uid`: 用户唯一标识符
- `txHash`: 区块链交易哈希，用于去重和验证
- `tokenSymbol`: 代币符号（USDT/USDC/BNB等）
- `chainId`: 链ID（97=BSC测试网等）
- `amount`: 充值金额，统一18位小数wei值
- `fromAddress`: 转账发起地址
- `userWalletAddress`: 用户专属钱包地址
- `confirmations`: 当前确认数
- `confirmedAt`: 交易确认时间

### 2. 订单支付通知 (order_payment)

**触发条件**：用户完成订单支付时发送（充值金额匹配到待支付订单）

**通知数据**：

```json
{
  "eventType": "order_payment",
  "timestamp": "2024-12-20T10:15:00.000Z",
  "data": {
    "orderNo": "ORDER_20241220_001",
    "orderDetails": {
      "title": "商品订单"
    },
    "expectedAmount": "10000000000000000000",
    "actualAmount": "10000000000000000000",
    "paidAt": "2024-12-20T10:15:00.000Z",
    "uid": "user12345",
    "txHash": "0xjkl012mno345pqr678stu901vwx234yzab567cdef890abc123def456ghi789",
    "tokenSymbol": "USDT",
    "chainId": "97",
    "fromAddress": "0x9876543210987654321098765432109876543210",
    "userWalletAddress": "0x1234567890123456789012345678901234567890",
    "confirmations": 12,
    "confirmedAt": "2024-12-20T10:15:00.000Z"
  }
}
```

**字段说明**：

- `orderNo`: 企业自定义订单号
- `orderDetails`: 完整的订单详情信息
- `expectedAmount`: 订单要求的支付金额（wei值）
- `actualAmount`: 实际收到的支付金额（wei值）
- `paidAt`: 支付完成时间
- 其他字段与充值通知相同

## 通知处理最佳实践

### 1. 验证流程

```
接收通知 → 验证签名 → 验证时间戳 → 解密数据 → 验证UID → 处理业务逻辑 → 返回响应
```

### 2. 安全检查

- **签名验证**：使用系统提供的公钥验证RSA-SHA256签名
- **时间戳验证**：检查时间戳是否在合理范围内（建议5分钟）
- **重放攻击防护**：记录已处理的nonce，防止重复处理
- **数据完整性**：解密后验证数据格式和必填字段

### 3. 幂等性处理和去重

- **去重标识**：使用 `uuid`字段（哈希值）作为去重和幂等性标识
- **去重处理**：B端用户必须基于 `uuid`进行去重，避免重复处理同一事件
- **幂等性保证**：对于相同的 `uuid`，多次通知应产生相同的处理结果
- **实现建议**：在数据库中记录已处理的 `uuid`，收到通知时先检查是否已处理

### 4. 错误处理

- **处理成功**：返回 `{"error": ""}`或 `{"error": null}`
- **处理失败**：返回 `{"error": "具体错误信息"}`
- **系统重试**：处理失败时，Paymaster系统会按指数退避策略重试

### 5. 响应时间要求

- 建议在30秒内完成处理并返回响应
- 超时的通知会被标记为失败并重试
- 复杂的业务逻辑建议异步处理

## 示例代码

### Python解密和验签示例

```python
import json
import base64
import hashlib
from Crypto.Cipher import AES
from Crypto.PublicKey import RSA
from Crypto.Signature import pkcs1_15
from Crypto.Hash import SHA256

def verify_and_decrypt_webhook(request_data, headers, api_key, system_public_key):
    # 1. 提取签名信息
    timestamp = headers.get('X-Paymaster-Timestamp')
    nonce = headers.get('X-Paymaster-Nonce')
    signature = headers.get('X-Paymaster-Signature')
  
    # 2. 验证时间戳（5分钟内有效）
    import time
    current_time = int(time.time() * 1000)
    if abs(current_time - int(timestamp)) > 300000:  # 5分钟
        raise Exception("Timestamp expired")
  
    # 3. 验证签名
    encrypted_data = request_data['data']
    sign_string = f"data={encrypted_data}&nonce={nonce}&timestamp={timestamp}"
  
    public_key = RSA.import_key(system_public_key)
    hash_obj = SHA256.new(sign_string.encode('utf-8'))
  
    try:
        pkcs1_15.new(public_key).verify(hash_obj, base64.b64decode(signature))
    except:
        raise Exception("Signature verification failed")
  
    # 4. 解密数据
    iv_b64, encrypted_b64 = encrypted_data.split(':')
    iv = base64.b64decode(iv_b64)
    encrypted_bytes = base64.b64decode(encrypted_b64)
  
    # 生成解密密钥
    key = hashlib.sha256(api_key.encode('utf-8')).digest()
  
    # AES解密
    cipher = AES.new(key, AES.MODE_CBC, iv)
    decrypted_data = cipher.decrypt(encrypted_bytes)
  
    # 去除padding
    padding_length = decrypted_data[-1]
    decrypted_data = decrypted_data[:-padding_length]
  
    # 解析JSON
    return json.loads(decrypted_data.decode('utf-8'))
```

### Node.js处理示例

```javascript
const crypto = require('crypto');

function verifyAndDecryptWebhook(requestData, headers, apiKey, systemPublicKey) {
    // 1. 提取签名信息
    const timestamp = headers['x-paymaster-timestamp'];
    const nonce = headers['x-paymaster-nonce'];
    const signature = headers['x-paymaster-signature'];
  
    // 2. 验证时间戳
    const currentTime = Date.now();
    if (Math.abs(currentTime - parseInt(timestamp)) > 300000) { // 5分钟
        throw new Error('Timestamp expired');
    }
  
    // 3. 验证签名
    const encryptedData = requestData.data;
    const signString = `data=${encryptedData}&nonce=${nonce}&timestamp=${timestamp}`;
  
    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(signString);
  
    if (!verifier.verify(systemPublicKey, signature, 'base64')) {
        throw new Error('Signature verification failed');
    }
  
    // 4. 解密数据
    const [ivB64, encryptedB64] = encryptedData.split(':');
    const iv = Buffer.from(ivB64, 'base64');
    const encrypted = Buffer.from(encryptedB64, 'base64');
  
    // 生成解密密钥
    const key = crypto.createHash('sha256').update(apiKey).digest();
  
    // AES解密
    const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);
    let decrypted = decipher.update(encrypted);
    decrypted = Buffer.concat([decrypted, decipher.final()]);
  
    // 解析JSON
    return JSON.parse(decrypted.toString('utf-8'));
}
```

### 去重处理示例

**Python去重实现**：

```python
def process_webhook_with_deduplication(webhook_data):
    """
    处理Webhook通知并进行去重
    """
    uuid = webhook_data.get('uuid')
  
    # 1. 检查是否已处理过此UUID
    if is_uuid_processed(uuid):
        print(f"UUID {uuid} 已处理过，跳过")
        return {"error": ""}  # 返回成功，避免重复处理
  
    try:
        # 2. 处理业务逻辑
        result = handle_business_logic(webhook_data)
      
        # 3. 记录UUID为已处理
        mark_uuid_as_processed(uuid)
      
        return {"error": ""}
      
    except Exception as e:
        print(f"处理UUID {uuid} 时发生错误: {str(e)}")
        return {"error": str(e)}

def is_uuid_processed(uuid):
    """检查UUID是否已处理过"""
    # 从数据库或缓存中检查
    # return db.query("SELECT 1 FROM processed_webhooks WHERE uuid = ?", [uuid]).exists()
    pass

def mark_uuid_as_processed(uuid):
    """标记UUID为已处理"""
    # 存储到数据库或缓存
    # db.execute("INSERT INTO processed_webhooks (uuid, processed_at) VALUES (?, ?)", [uuid, datetime.now()])
    pass
```

**Node.js去重实现**：

```javascript
async function processWebhookWithDeduplication(webhookData) {
    const uuid = webhookData.uuid;
  
    // 1. 检查是否已处理过此UUID
    const isProcessed = await isUuidProcessed(uuid);
    if (isProcessed) {
        console.log(`UUID ${uuid} 已处理过，跳过`);
        return { error: "" }; // 返回成功，避免重复处理
    }
  
    try {
        // 2. 处理业务逻辑
        await handleBusinessLogic(webhookData);
      
        // 3. 记录UUID为已处理
        await markUuidAsProcessed(uuid);
      
        return { error: "" };
      
    } catch (error) {
        console.error(`处理UUID ${uuid} 时发生错误:`, error.message);
        return { error: error.message };
    }
}

async function isUuidProcessed(uuid) {
    // 从数据库或Redis中检查
    // return await redis.exists(`processed_webhook:${uuid}`);
}

async function markUuidAsProcessed(uuid) {
    // 存储到数据库或Redis（建议设置过期时间）
    // await redis.setex(`processed_webhook:${uuid}`, 86400, '1'); // 24小时过期
}
```

## 常见问题处理

### 1. 签名验证失败

- 检查系统公钥是否正确
- 确认签名字符串拼接格式正确
- 验证Base64解码是否正确

### 2. 解密失败

- 确认API密钥是否正确
- 检查IV和加密数据的分离是否正确
- 验证AES解密参数设置

### 3. 重复通知和去重

- **去重机制**：使用 `uuid`字段（哈希值）进行去重和幂等性检查
- **存储方案**：建议使用数据库或Redis记录已处理的 `uuid`
- **处理策略**：收到重复通知时，直接返回成功响应，避免重复处理业务逻辑
- **过期策略**：建议设置合理的过期时间（如24-48小时）清理历史记录

### 4. 通知丢失

- 实现重试机制和失败处理
- 定期查询相关接口确认状态
- 设置监控和告警机制

## 支持的区块链网络

系统使用SLIP44标准的Chain ID，兼容EVM和非EVM网络：

- **EVM兼容链**：
  - Ethereum主网 (chainId: 60, evmChainId: 1)
  - Optimism主网 (chainId: 614, evmChainId: 10)
  - BSC主网 (chainId: 714, evmChainId: 56)
  - Polygon主网 (chainId: 966, evmChainId: 137)
  - Arbitrum One (chainId: 9001, evmChainId: 42161)
  - Avalanche C-Chain (chainId: 9005, evmChainId: 43114)
- **TRON网络**：
  - TRON主网 (chainId: 195)
- **Bitcoin网络**：
  - Bitcoin主网 (chainId: 0)

> **SLIP44标准**: 我们使用SLIP44标准的ChainId作为主要标识符，确保跨链兼容性。每个EVM链同时提供对应的EVM ChainId用于Web3钱包连接。

## 企业地址池机制

### 地址池概念

系统为每个企业用户自动在所有支持的区块链上生成两类专属地址：

### 地址池类型

1. **用户钱包地址（隐私收款）**:

   - 每个UID对应一个独立的钱包地址
   - 用户直接转账到该地址，保护用户隐私
   - 支持该链上的所有通证类型（ETH、USDT、USDC等）
   - 系统根据钱包地址自动识别对应的UID
2. **收款池地址（归集目标）**:

   - 系统自动归集所有用户钱包地址中的资产
   - 作为隐私转账的归集目标地址
   - 企业最终的资金管理地址
3. **提现池地址**:

   - 用于企业资金中转
   - 企业需要先将资金转入提现池，再发起提现申请
   - 通过隐私转账技术保护资金来源

### 隐私收款机制

**核心特性**：

1. **一用户一地址**: 每个UID对应唯一的钱包地址，保护用户隐私
2. **自动识别**: 系统根据钱包地址自动识别对应的UID
3. **实时通知**: 收到转账后，系统通过Webhook向企业后端发送通知
4. **隐私归集**: 自动通过隐私方式将用户钱包资产归集到收款池

**隐私保护优势**：

- 用户之间无法通过地址追溯其他用户的交易
- 企业无法直接关联用户身份与区块链地址
- 所有资金流转通过隐私技术处理，保护商业机密

### 自动归集策略

**归集触发条件**：

1. **定量归集**: 达到设定金额阈值（如1万USDT）立即归集
2. **定时归集**: 超过设定时间（如24/48小时）且有余额则归集
3. **混合策略**: 同时支持金额和时间双重条件

**支持资产类型**：

- 原生代币：ETH（Ethereum）、BNB（BSC）、TRX（TRON）
- ERC20代币：USDT、USDC、WETH等
- TRC20代币：USDT（TRON）等
- 其他配置的标准代币

**归集流程**：

```
用户钱包地址 → 隐私转账 → 收款池地址 → 企业管理
```

### 资金流转说明

**隐私收款流程**：

```
用户转账 → 用户钱包地址 → Webhook通知 → 隐私归集 → 收款池地址
```

**提现流程**：

```
企业资金 → 提现池地址 → 隐私转账 → 用户目标地址
```

**详细收款流程**：

1. 用户直接转账到专属钱包地址
2. 系统检测到转账，根据地址识别UID
3. 通过Webhook向企业后端发送到账通知
4. 系统根据归集策略自动隐私转账到收款池
5. 企业在收款池中统一管理所有资金

**详细提现流程**：

1. 企业查询提现池地址
2. 企业将资金转入对应链的提现池
3. 企业发起提现申请
4. 系统自动通过隐私转账将资金转到目标地址
5. 目标地址无法查询资金的实际来源，保护企业隐私

## 参数验证规则

- **UID**: 只能包含字母和数字
- **订单号 (orderNo)**: 可以包含字母、数字和下划线，最长100字符
- **金额**: 必须为正整数字符串格式，表示最小单位（wei值，18位小数）
- **Token ID**: 用于标识具体的通证类型，使用统一的十六进制标识符（0x01=USDT, 0x02=USDC, 0x03=WETH）
- **链类型**: 支持EVM、TRON和BTC三种类型
- **交易哈希 (txHash)**: 区块链交易的唯一标识符，用于去重和验证

## 错误处理

- 所有接口采用统一的错误响应格式
- 错误码参考文档中的错误码定义表

## B端用户集成建议

### 密钥管理

#### B端用户密钥对（用于请求签名）

B端用户需要自行生成RSA密钥对，用于对API请求进行签名：

```bash
# 生成RSA密钥对（推荐2048位或4096位）
openssl genrsa -out enterprise_private_key.pem 2048
openssl rsa -in enterprise_private_key.pem -pubout -out enterprise_public_key.pem
```

#### 系统密钥对（用于回调通知签名）

系统会为每个企业自动生成RSA密钥对，用于对回调通知进行签名：

- 系统公钥：提供给B端用户，用于验证回调通知的签名
- 系统私钥：由系统保管，用于对回调通知进行签名

#### 密钥格式要求

- **算法**：RSA-2048位（最低要求）或RSA-4096位（推荐）
- **格式**：标准PEM格式
- **编码**：UTF-8字符编码
- **私钥**：无密码保护（便于自动化程序处理）
- **公钥**：PKCS#1或PKCS#8格式均可

#### 安全存储建议

- B端用户私钥应存储在安全的密钥管理系统中
- 避免在代码库中直接存储密钥
- 使用环境变量或配置文件管理密钥
- 定期轮换密钥以提高安全性

#### 集成步骤

**第一阶段：企业注册（立即可用）**

1. **企业注册**：调用 `POST /enterprise/register` 接口完成注册
   - 无需任何认证，直接注册
   - 立即获得API KEY、API Secret和系统公钥
   - 企业状态立即变为 `active`
   - 系统自动部署区块链基础设施

**第二阶段：API配置和集成**

2. **生成B端用户密钥对**：自行生成RSA2048密钥对，用于API请求签名

   ```bash
   openssl genrsa -out enterprise_private_key.pem 2048
   openssl rsa -in enterprise_private_key.pem -pubout -out enterprise_public_key.pem
   ```
3. **上传B端用户公钥**：调用 `POST /management/upload-public-key` 接口

   - 使用注册时获得的API KEY进行认证
   - 上传自行生成的RSA公钥
4. **配置webhook地址**：调用 `POST /management/webhook-config` 接口

   - 配置接收系统通知的回调地址
   - 设置订阅的事件类型
5. **测试webhook连接**：调用 `POST /management/webhook-test` 接口验证配置

   - 验证webhook地址的连通性
   - 测试签名验证流程
6. **查询地址池信息**：调用 `GET /management/address-pools/{chainId}` 获取各链收款池和提现池地址

   - 获取系统自动创建的地址池信息
   - 了解收款池和提现池地址

**第三阶段：业务功能使用**

7. **配置自动归集策略**：调用 `POST /management/auto-collection-config` 接口

   - 配置用户钱包资产的自动归集规则
   - 设置不同Token的归集阈值和策略
8. **实现接口调用**：使用API KEY认证和私钥签名调用业务接口

   - 生成用户充值地址
   - 处理提现申请
   - 创建支付订单
9. **实现通知接收**：使用系统公钥验证回调通知的签名

   - 处理充值通知
   - 处理提现通知
   - 处理归集通知
10. **生产环境验证**：在生产环境验证完整的交互流程

    - 测试完整的资金流转
    - 验证安全机制
    - 监控系统运行状态

**去中心化优势**：

- 🚀 **即注即用**：注册完成立即可使用，无需等待
- 🔄 **全程自动化**：从注册到部署的完整自动化流程
- 🌐 **完全去中心化**：无中心化审核，符合Web3精神
- ⚡ **零等待时间**：注册后立即激活所有功能

### 进阶功能配置

完成基本集成后，企业可以使用以下进阶功能：

11. **配置自动归集策略**：支持多种配置方式

    - **全量配置**：`POST /management/auto-collection-config` - 一次性配置所有策略
    - **单Token配置**：`PUT /management/auto-collection-config/token/{tokenId}` - 针对特定资产调整策略
    - **批量配置**：`POST /management/auto-collection-config/batch` - 批量初始化多个Token策略
    - **个性化阈值**：每种资产可设置不同的金额和时间阈值
      - USDT: 1万立即归集，48小时后100+归集
      - WETH: 100个立即归集，24小时后0.01+归集
      - wBTC: 5个立即归集，7天后0.1+归集
12. **监控和查询**：

    - 查询企业地址池：`GET /management/address-pools/{chainId}`
    - 查询充值记录：`GET /management/deposit-records`
    - 查询提现记录：`GET /management/withdrawal-records`
    - 查询归集记录：`GET /management/collection-records`
    - 实时监控资金流水和自动归集执行情况

---

# API接口分类

本系统提供四大类API接口，满足不同的业务需求：

## 接口分类概述

### 0. 企业管理接口 🏢

用于企业注册和管理，完全去中心化的自助服务：

- **0.1** 企业注册 `POST /enterprise/register`
- **0.2** 查询企业状态 `GET /enterprise/status/{enterpriseId}`
- **0.3** 企业信息更新 `PUT /enterprise/update`
- **0.4** 重新生成API凭证 `POST /enterprise/regenerate-credentials`

### 1. 配置类接口 🔧

用于系统初始化和参数配置，集成前的必要步骤：

- **1.1** 上传B端用户公钥 `POST /management/upload-public-key`
- **1.2** 获取系统公钥 `GET /management/system-public-key`
- **1.3** 配置Webhook地址 `POST /management/webhook-config`
- **1.4** 测试Webhook连接 `POST /management/webhook-test`
- **1.5** 查询企业配置 `GET /management/enterprise-config`
- **1.6** 配置自动归集策略 `POST /management/auto-collection-config`
- **1.7** 更新单个Token策略 `PUT /management/auto-collection-config/token/{tokenId}`
- **1.8** 批量配置Token策略 `POST /management/auto-collection-config/batch`

### 2. 业务类接口 💼

核心业务功能接口，资金相关的主要操作：

- **2.1** 生成充值地址 `POST /deposit/generate-address`
- **2.2** 提现申请 `POST /withdrawal/request`
- **2.3** 创建支付订单 `POST /order/create`
- **2.4** 执行安全提现转账 `POST /withdrawal/execute/{withdrawalId}`
- **2.5** 批量执行安全转账 `POST /transfer/batch-execute`

### 3. 查询类接口 🔍

用于查询各类状态和记录信息：

- **3.1** 查询企业地址池 `GET /management/address-pools/{chainId}`
- **3.2** 查询订单状态 `GET /order/status/{orderId}`
- **3.3** 查询提现申请状态 `GET /withdrawal/status/{uid}/{id}`
- **3.4** 查询充值记录 `GET /management/deposit-records`
- **3.5** 查询提现记录 `GET /management/withdrawal-records`
- **3.6** 查询自动归集配置 `GET /management/auto-collection-config`
- **3.7** 查询归集记录 `GET /management/collection-records`
- **3.8** 查询转账记录 `GET /management/transfer-records`

### 4. 管理端接口 👨‍💼

管理员认证、审批和审计管理：

- **4.1** 管理员登录 `POST /admin/login`
- **4.2** 管理员登出 `POST /admin/logout`
- **4.3** 查询待签名的收款地址 `GET /admin/collection-addresses/pending`
- **4.4** 设置收款地址签名 `POST /admin/collection-addresses/{configId}/sign`
- **4.5** 查询企业审计日志 `GET /admin/enterprises/{enterpriseId}/audit-logs`
- **4.6** 查询管理员操作日志 `GET /admin/operation-logs`
- **4.7** 获取审计统计信息 `GET /admin/audit-statistics`
- **4.8** 查询所有转账记录 `GET /admin/transfer-records`

---

# 零、企业管理接口 🏢

企业管理接口用于企业注册、审核和管理，是使用系统的前置步骤。

## 0.1 企业注册申请

### 接口信息

- **路径**: `POST /enterprise/register`
- **说明**: 企业自助注册申请接口，无需认证，B端用户可直接申请企业账户

### 重要特性

- **公开接口**: 无需任何认证，任何企业都可以申请
- **立即获得凭证**: 申请提交后立即返回API Key、API Secret和系统公钥
- **立即激活**: 注册完成后企业立即激活，无需等待审核
- **自动部署**: 系统自动部署区块链合约和地址池
- **完全去中心化**: 无中心化审核，符合去中心化理念

### 请求参数

| 参数名          | 类型   | 必填 | 说明                                       |
| --------------- | ------ | ---- | ------------------------------------------ |
| name            | string | ✓   | 企业名称，最长200字符，必须唯一            |
| contactEmail    | string | ✓   | 联系邮箱，用于重要通知                     |
| contactPhone    | string | -    | 联系电话，建议提供                         |
| businessLicense | string | -    | 营业执照号码或企业注册号                   |
| description     | string | -    | 企业描述，最长1000字符                     |
| supportedChains | array  | -    | 支持的区块链网络，默认["60", "714", "195"] |
| webhookUrl      | string | -    | Webhook通知地址，必须是HTTPS               |

### 请求示例

```json
{
  "name": "示例科技有限公司",
  "contactEmail": "admin@example.com",
  "contactPhone": "+86-138-0000-0000",
  "businessLicense": "91310000123456789X",
  "description": "专注于区块链支付解决方案的技术公司",
  "supportedChains": ["60", "714", "195"],
  "webhookUrl": "https://api.example.com/webhook/paymaster"
}
```

### 响应示例

```json
{
  "success": true,
  "data": {
    "enterpriseId": "550e8400-e29b-41d4-a716-446655440000",
    "status": "active",
    "apiKey": "ak_1234567890abcdef1234567890abcdef12345678",
    "apiSecret": "as_abcdef1234567890abcdef1234567890abcdef12",
    "systemPublicKey": "-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA...\n-----END PUBLIC KEY-----",
    "deploymentResults": {
      "60": {
        "success": true,
        "contractAddress": "0x1234567890123456789012345678901234567890",
        "collectorAddress": "0xabcdefabcdefabcdefabcdefabcdefabcdefabcdef"
      },
      "714": {
        "success": true,
        "contractAddress": "0x9876543210987654321098765432109876543210",
        "collectorAddress": "0xfedcbafedcbafedcbafedcbafedcbafedcbafedcba"
      }
    },
    "message": "企业注册成功！区块链基础设施已自动部署完成，您可以立即开始使用API服务。"
  },
  "message": "企业注册成功，立即可用",
  "timestamp": 1703123456789
}
```

### 响应字段说明

| 字段名                                       | 类型   | 说明                                          |
| -------------------------------------------- | ------ | --------------------------------------------- |
| enterpriseId                                 | string | 企业唯一标识符，用于后续查询和管理            |
| status                                       | string | 企业状态，注册成功后立即为 `active`         |
| apiKey                                       | string | API密钥，用于后续接口认证                     |
| apiSecret                                    | string | API密钥，用于数字签名计算                     |
| systemPublicKey                              | string | 系统为企业生成的公钥，用于验证Webhook通知签名 |
| deploymentResults                            | object | 区块链基础设施部署结果                        |
| deploymentResults.{chainId}.contractAddress  | string | 企业合约地址                                  |
| deploymentResults.{chainId}.collectorAddress | string | 收集器地址                                    |

### 重要提醒

⚠️ **立即保存凭证**: API Secret在响应中完整显示，请立即保存，后续不会再次显示完整内容
✅ **立即可用**: 企业注册成功后状态立即为 `active`，可以立即开始使用所有API功能
🚀 **自动部署**: 注册过程中系统自动部署区块链基础设施，包括合约和地址池

## 0.2 查询企业状态

### 接口信息

- **路径**: `GET /enterprise/status/{enterpriseId}`
- **说明**: 查询企业状态和基础设施部署情况，公开接口无需认证

### 路径参数

| 参数名       | 类型   | 必填 | 说明                             |
| ------------ | ------ | ---- | -------------------------------- |
| enterpriseId | string | ✓   | 企业ID，注册时返回的enterpriseId |

### 请求示例

```http
GET /enterprise/status/550e8400-e29b-41d4-a716-446655440000
```

### 响应示例

**企业状态查询**:

```json
{
  "success": true,
  "data": {
    "enterpriseId": "550e8400-e29b-41d4-a716-446655440000",
    "name": "示例科技有限公司",
    "status": "active",
    "apiKey": "ak_12345***************",
    "createdAt": "2024-12-20T10:00:00Z",
    "deploymentResults": {
      "60": {
        "success": true,
        "contractAddress": "0x1234567890123456789012345678901234567890",
        "collectorAddress": "0xabcdefabcdefabcdefabcdefabcdefabcdefabcdef",
        "deployedAt": "2024-12-20T10:00:05Z"
      },
      "714": {
        "success": true,
        "contractAddress": "0x9876543210987654321098765432109876543210",
        "collectorAddress": "0xfedcbafedcbafedcbafedcbafedcbafedcbafedcba",
        "deployedAt": "2024-12-20T10:00:08Z"
      }
    },
    "supportedChains": ["60", "714", "195"],
    "nextSteps": "企业已激活，可以开始使用API服务"
  },
  "message": "查询成功",
  "timestamp": 1703123456789
}
```

### 状态说明

| 状态值    | 说明                     |
| --------- | ------------------------ |
| active    | 企业已激活，所有功能可用 |
| suspended | 企业已暂停（仅在违规时） |

## 0.3 企业信息更新

### 接口信息

- **路径**: `PUT /enterprise/update`
- **说明**: 更新企业基本信息，需要API Key认证

### 请求参数

| 参数名        | 类型   | 必填 | 说明            |
| ------------- | ------ | ---- | --------------- |
| name          | string | -    | 企业名称        |
| contactEmail  | string | -    | 联系邮箱        |
| contactPhone  | string | -    | 联系电话        |
| description   | string | -    | 企业描述        |
| webhookUrl    | string | -    | Webhook地址     |
| webhookEvents | array  | -    | Webhook事件类型 |

### 请求示例

```json
{
  "name": "新的企业名称",
  "contactEmail": "new-admin@example.com",
  "description": "更新后的企业描述",
  "webhookUrl": "https://new-api.example.com/webhook/paymaster",
  "webhookEvents": ["deposit", "withdrawal", "collection"]
}
```

### 响应示例

```json
{
  "success": true,
  "data": {
    "enterpriseId": "550e8400-e29b-41d4-a716-446655440000",
    "updatedFields": ["name", "contactEmail", "description", "webhookUrl"]
  },
  "message": "企业信息更新成功",
  "timestamp": 1703123456789
}
```

## 0.4 重新生成API凭证

### 接口信息

- **路径**: `POST /enterprise/regenerate-credentials`
- **说明**: 重新生成API Key和API Secret，需要API Key认证

### 重要警告

⚠️ **立即失效**: 调用此接口后，旧的API凭证立即失效
⚠️ **系统影响**: 需要更新所有使用旧凭证的系统和配置
⚠️ **不可恢复**: 旧凭证无法恢复，请谨慎操作

### 响应示例

```json
{
  "success": true,
  "data": {
    "apiKey": "ak_newfedcba0987654321fedcba0987654321fedcba",
    "apiSecret": "as_new9876543210abcdef9876543210abcdef9876543",
    "message": "请妥善保管新的API凭证，旧凭证将立即失效"
  },
  "message": "API凭证重新生成成功",
  "timestamp": 1703123456789
}
```

---

# 一、配置类接口 🔧

配置类接口用于系统初始化和参数配置，是企业注册后的必要配置步骤。

**前置条件**: 企业必须已完成注册，状态为 `active`。

## 1.1 上传B端用户公钥

### 接口信息

- **路径**: `POST /management/upload-public-key`
- **说明**: 上传企业的RSA公钥，用于Paymaster系统验证API请求签名

### 请求参数

| 参数名    | 类型   | 必填 | 说明                   |
| --------- | ------ | ---- | ---------------------- |
| publicKey | string | ✓   | RSA公钥内容（PEM格式） |
| keyName   | string | -    | 密钥名称，便于管理     |

### 请求示例

```json
{
  "publicKey": "-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA...\n-----END PUBLIC KEY-----",
  "keyName": "enterprise_production_key"
}
```

### 响应示例

```json
{
  "success": true,
  "data": {
    "keyId": "key_123456",
    "status": "active"
  },
  "message": "公钥上传成功",
  "timestamp": 1703123456789
}
```

## 1.2 获取系统公钥

### 接口信息

- **路径**: `GET /management/system-public-key`
- **说明**: 获取Paymaster系统为企业生成的公钥，用于验证回调通知签名

### 响应示例

```json
{
  "success": true,
  "data": {
    "publicKey": "-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA...\n-----END PUBLIC KEY-----",
    "keyId": "system_key_789",
    "algorithm": "RSA-2048",
    "createdAt": "2024-12-20T10:30:00Z"
  },
  "message": "获取成功",
  "timestamp": 1703123456789
}
```

## 1.3 配置Webhook地址

### 接口信息

- **路径**: `POST /management/webhook-config`
- **说明**: 配置接收系统通知的webhook URL

### 请求参数

| 参数名     | 类型    | 必填 | 说明                                      |
| ---------- | ------- | ---- | ----------------------------------------- |
| webhookUrl | string  | ✓   | webhook接收地址，必须是HTTPS              |
| events     | array   | ✓   | 订阅的事件类型：["deposit", "withdrawal"] |
| retryCount | integer | -    | 重试次数，默认3次                         |
| timeout    | integer | -    | 超时时间（秒），默认30秒                  |

### 请求示例

```json
{
  "webhookUrl": "https://api.example.com/webhook/paymaster",
  "events": ["deposit", "withdrawal"],
  "retryCount": 3,
  "timeout": 30
}
```

### 响应示例

```json
{
  "success": true,
  "data": {
    "configId": "webhook_config_456",
    "status": "active",
    "testResult": "success"
  },
  "message": "Webhook配置成功",
  "timestamp": 1703123456789
}
```

## 1.4 测试Webhook连接

### 接口信息

- **路径**: `POST /management/webhook-test`
- **说明**: 测试webhook地址的连通性和签名验证

### 请求参数

| 参数名   | 类型   | 必填 | 说明                       |
| -------- | ------ | ---- | -------------------------- |
| testData | object | -    | 测试数据，默认发送测试通知 |

### 响应示例

```json
{
  "success": true,
  "data": {
    "responseTime": 245,
    "statusCode": 200,
    "responseBody": "{\"error\":\"\"}",
    "signatureValid": true
  },
  "message": "Webhook测试成功",
  "timestamp": 1703123456789
}
```

## 1.5 查询企业配置

### 接口信息

- **路径**: `GET /management/enterprise-config`
- **说明**: 查询企业的完整配置信息

### 响应示例

```json
{
  "success": true,
  "data": {
    "enterpriseId": "ent_123",
    "apiKey": "ak_***************",
    "publicKeyStatus": "active",
    "webhookConfig": {
      "url": "https://api.example.com/webhook/paymaster",
      "events": ["deposit", "withdrawal"],
      "status": "active"
    },
    "systemPublicKey": {
      "keyId": "system_key_789",
      "algorithm": "RSA-2048"
    }
  },
  "message": "查询成功",
  "timestamp": 1703123456789
}
```

## 1.6 配置自动归集策略

### 接口信息

- **路径**: `POST /management/auto-collection-config`
- **说明**: 配置用户钱包地址的自动隐私归集策略，支持定量和定时双重触发条件
- **重要说明**: 当配置中包含新的收款地址时，配置会处于待签名状态，需要管理端通过签名确认后才能生效

### 隐私归集机制

- **源地址**: 用户专属钱包地址（每个UID对应一个地址）
- **目标地址**: 企业收款池地址
- **转账方式**: 隐私转账技术，保护资金来源和流向
- **支持资产**: 原生代币（ETH、BNB、TRX）和标准代币（USDT、USDC等）

### 请求参数

| 参数名        | 类型    | 必填 | 说明                                                       |
| ------------- | ------- | ---- | ---------------------------------------------------------- |
| enabled       | boolean | ✓   | 是否启用自动归集                                           |
| targetAddress | string  | ✓   | 归集目标地址（收款池地址），如果是新地址需要管理端签名确认 |
| strategies    | array   | ✓   | 归集策略列表                                               |

#### strategies 对象结构

| 参数名          | 类型    | 必填 | 说明                                             |
| --------------- | ------- | ---- | ------------------------------------------------ |
| tokenId         | string  | ✓   | 通证类型                                         |
| chainId         | string  | ✓   | 链ID                                             |
| amountThreshold | string  | -    | 金额阈值（18位小数精度），达到此金额立即归集     |
| timeThreshold   | integer | -    | 时间阈值（小时），超过此时间且满足最小金额则归集 |
| minAmount       | string  | -    | 最小归集金额（18位小数精度）                     |
| maxAmount       | string  | -    | 最大归集金额（18位小数精度），超过此金额分批归集 |
| batchSize       | string  | -    | 批量归集单次金额（18位小数精度）                 |
| priority        | integer | -    | 优先级，数值越小优先级越高，默认100              |
| enabled         | boolean | -    | 是否启用此策略，默认true                         |

### 请求示例

```json
{
  "enabled": true,
  "targetAddress": "0x9876543210987654321098765432109876543210",
  "strategies": [
    {
      "tokenId": "0x01",
      "chainId": "60",
      "amountThreshold": "10000000000000000000000",
      "timeThreshold": 48,
      "minAmount": "100000000000000000000",
      "maxAmount": "100000000000000000000000",
      "batchSize": "50000000000000000000000",
      "priority": 1,
      "enabled": true
    },
    {
      "tokenId": "0x01",
      "chainId": "714",
      "amountThreshold": "20000000000000000000000",
      "timeThreshold": 24,
      "minAmount": "50000000000000000000",
      "priority": 2,
      "enabled": true
    },
    {
      "tokenId": "0x02",
      "chainId": "60",
      "amountThreshold": "5000000000000000000000",
      "timeThreshold": 72,
      "minAmount": "1000000000000000000000",
      "priority": 3,
      "enabled": true
    },
    {
      "tokenId": "0x03",
      "chainId": "60",
      "amountThreshold": "100000000000000000",
      "timeThreshold": 24,
      "minAmount": "10000000000000000",
      "priority": 4,
      "enabled": true
    },
    {
      "tokenId": "0x04",
      "chainId": "60",
      "amountThreshold": "5000000000000000000",
      "timeThreshold": 168,
      "minAmount": "100000000000000000",
      "priority": 5,
      "enabled": true
    }
  ]
}
```

### 响应示例

**收款地址已签名（配置立即生效）**：

```json
{
  "success": true,
  "data": {
    "configId": "collection_config_789",
    "status": "active",
    "strategiesCount": 5,
    "nextExecutionTime": "2024-12-20T15:00:00Z",
    "targetAddressStatus": "verified"
  },
  "message": "自动归集策略配置成功",
  "timestamp": 1703123456789
}
```

**收款地址需要签名（配置待审批）**：

```json
{
  "success": true,
  "data": {
    "configId": "collection_config_789",
    "status": "pending_signature",
    "strategiesCount": 5,
    "targetAddressStatus": "pending_signature",
    "pendingAddress": "0x9876543210987654321098765432109876543210"
  },
  "message": "自动归集策略配置已提交，收款地址需要管理端签名确认",
  "timestamp": 1703123456789
}
```

### 配置说明

上述示例展示了针对不同资产的个性化归集策略：

**USDT (0x01) 策略**：

- **Ethereum**: 1万USDT立即归集，或48小时后大于100USDT归集
- **BSC**: 2万USDT立即归集，或24小时后大于50USDT归集

**USDC (0x02) 策略**：

- **Ethereum**: 5000USDC立即归集，或72小时后大于1000USDC归集

**WETH (0x03) 策略**：

- **Ethereum**: 100ETH立即归集，或24小时后大于0.01ETH归集

**wBTC (0x04) 策略**：

- **Ethereum**: 5BTC立即归集，或7天后大于0.1BTC归集

### 策略触发逻辑

系统会按以下逻辑执行归集：

1. **金额优先**：达到 `amountThreshold`立即触发归集
2. **时间兜底**：超过 `timeThreshold`且余额≥`minAmount`触发归集
3. **分批处理**：单次余额超过 `maxAmount`时，按 `batchSize`分批归集
4. **优先级排序**：多个策略同时满足条件时，按 `priority`排序执行
5. **策略开关**：可通过 `enabled`字段单独控制每个策略

## 1.7 更新单个Token策略

### 接口信息

- **路径**: `PUT /management/auto-collection-config/token/{tokenId}`
- **说明**: 更新指定Token的归集策略，支持单独调整某个资产的配置

### 路径参数

| 参数名  | 类型   | 必填 | 说明       |
| ------- | ------ | ---- | ---------- |
| tokenId | string | ✓   | 通证标识符 |

### 请求参数

| 参数名     | 类型  | 必填 | 说明                      |
| ---------- | ----- | ---- | ------------------------- |
| strategies | array | ✓   | 该Token在各链上的策略配置 |

### 请求示例

```json
{
  "strategies": [
    {
      "chainId": "60",
      "amountThreshold": "15000000000",
      "timeThreshold": 36,
      "minAmount": "200000000",
      "maxAmount": "200000000000",
      "batchSize": "100000000000",
      "priority": 1,
      "enabled": true
    },
    {
      "chainId": "714",
      "amountThreshold": "25000000000",
      "timeThreshold": 12,
      "minAmount": "100000000",
      "priority": 2,
      "enabled": true
    }
  ]
}
```

### 响应示例

```json
{
  "success": true,
  "data": {
    "tokenId": "0x01",
    "tokenSymbol": "USDT",
    "updatedStrategies": 2,
    "nextExecutionTime": "2024-12-20T15:00:00Z"
  },
  "message": "USDT归集策略更新成功",
  "timestamp": 1703123456789
}
```

## 1.8 批量配置Token策略

### 接口信息

- **路径**: `POST /management/auto-collection-config/batch`
- **说明**: 批量配置多个Token的归集策略，适用于初始化配置

### 请求参数

| 参数名        | 类型   | 必填 | 说明                       |
| ------------- | ------ | ---- | -------------------------- |
| targetAddress | string | ✓   | 归集目标地址（收款池地址） |
| tokenConfigs  | array  | ✓   | Token配置列表              |

#### tokenConfigs 对象结构

| 参数名                 | 类型    | 必填 | 说明         |
| ---------------------- | ------- | ---- | ------------ |
| tokenId                | string  | ✓   | 通证标识符   |
| defaultAmountThreshold | string  | -    | 默认金额阈值 |
| defaultTimeThreshold   | integer | -    | 默认时间阈值 |
| defaultMinAmount       | string  | -    | 默认最小金额 |
| chainSpecific          | array   | -    | 链特定配置   |

### 请求示例

```json
{
  "targetAddress": "0x9876543210987654321098765432109876543210",
  "tokenConfigs": [
    {
      "tokenId": "0x01",
      "defaultAmountThreshold": "10000000000",
      "defaultTimeThreshold": 48,
      "defaultMinAmount": "100000000",
      "chainSpecific": [
        {
          "chainId": "714",
          "amountThreshold": "20000000000",
          "timeThreshold": 24
        }
      ]
    },
    {
      "tokenId": "0x02",
      "defaultAmountThreshold": "5000000000",
      "defaultTimeThreshold": 72,
      "defaultMinAmount": "1000000000"
    },
    {
      "tokenId": "0x03",
      "defaultAmountThreshold": "100000000000000000",
      "defaultTimeThreshold": 24,
      "defaultMinAmount": "10000000000000000"
    }
  ]
}
```

### 响应示例

```json
{
  "success": true,
  "data": {
    "totalTokens": 3,
    "totalStrategies": 7,
    "successCount": 7,
    "failedCount": 0,
    "configId": "batch_config_456"
  },
  "message": "批量配置成功",
  "timestamp": 1703123456789
}
```

---

# 二、业务类接口 💼

业务类接口是系统的核心功能，包括资金相关的操作。

## 2.1 生成充值地址

### 接口信息

- **路径**: `POST /deposit/generate-address`
- **标签**: 充值相关接口
- **说明**: 为B端用户生成专属的隐私钱包地址。每个UID在每条链上对应唯一地址，保护用户隐私。**同时支持地址查询功能**：如果地址已存在则返回现有地址，如果不存在则创建新地址。

### 隐私收款特性

- **一用户一地址**: 每个UID在每条链上只有一个专属钱包地址
- **隐私保护**: 用户之间无法通过地址追溯其他用户交易
- **自动识别**: 系统根据钱包地址自动识别对应的UID
- **全通证支持**: 生成的地址可以接收该链上的所有支持通证
- **实时通知**: 收到转账后自动通过Webhook通知企业后端
- **自动归集**: 系统根据策略自动将资产隐私归集到收款池

### 重要特性

- **地址查询功能**: 同一UID在同一链上只会生成一个地址，重复请求返回已存在地址
- **智能生成/查询**: 如果地址已存在则返回现有地址，如果不存在则创建新地址
- **自动归集激活**: 地址生成后立即激活自动归集策略
- **全通证支持**: 支持原生代币（ETH、BNB、TRX）和标准代币（USDT、USDC等）
- **并发安全**: 使用原子操作防止并发创建重复地址

### 支持的区块链网络

系统使用SLIP44标准的Chain ID，兼容EVM和非EVM网络：

| Chain ID | 网络名称     | 类型    | SLIP44编号 | 原生代币 |
| -------- | ------------ | ------- | ---------- | -------- |
| 60       | Ethereum主网 | EVM     | 60         | ETH      |
| 714      | BSC主网      | EVM     | 714        | BNB      |
| 195      | TRON主网     | TRON    | 195        | TRX      |
| 0        | Bitcoin主网  | Bitcoin | 0          | BTC      |

### 支持的Token映射表

| Token ID | 通证符号 | 说明             | 原生小数位                   | 系统小数位     |
| -------- | -------- | ---------------- | ---------------------------- | -------------- |
| 0x01     | BNB      | BSC原生代币      | 18位                         | **18位** |
| 0x02     | USDT     | 泰达币           | 6位(TRON)/6位(ETH)/18位(BSC) | **18位** |
| 0x03     | USDC     | USD Coin         | 6位(TRON)/6位(ETH)/18位(BSC) | **18位** |
| 0x04     | WETH     | Wrapped Ethereum | 18位                         | **18位** |

**重要提醒**：

- 所有Token在系统中统一使用18位小数精度
- 系统自动处理不同链上Token的原生小数位转换
- 例如：1 USDT = 1000000000000000000 (18位小数格式)

### 参数验证

- UID必须为字母或数字组合
- chainId必填，使用SLIP44标准的Chain ID

### 请求参数

| 参数名  | 类型   | 必填 | 说明                                                                                                                                                                                                    |
| ------- | ------ | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| uid     | string | ✓   | 用户唯一标识符，只能包含字母和数字，最长100字符                                                                                                                                                         |
| chainId | string | ✓   | 区块链网络ID（SLIP44标准），指定要生成地址的区块链：`<br>`- "60": Ethereum主网`<br>`- "714": BSC主网`<br>`- "195": TRON主网`<br>`- "0": Bitcoin主网`<br>`生成的地址可接收该链上的所有支持通证 |

### 请求示例

**生成/查询Ethereum地址**：

```json
{
  "uid": "user12345",
  "chainId": "60"
}
```

**查询特定UID的地址**（如果地址不存在会自动创建）：

```json
{
  "uid": "user12345",
  "chainId": "60"
}
```

**生成BSC地址**：

```json
{
  "uid": "user67890",
  "chainId": "714"
}
```

**生成TRON地址**：

```json
{
  "uid": "user99999",
  "chainId": "195"
}
```

**生成Bitcoin地址**：

```json
{
  "uid": "user88888",
  "chainId": "0"
}
```

### 响应格式

**成功响应 (200)**：

**Ethereum地址生成/查询示例**：

```json
{
  "success": true,
  "data": {
    "depositAddress": "0x1234567890123456789012345678901234567890",
    "validTime": null,
    "addressId": 12345,
    "chainId": "60",
    "supportedTokens": [
      {
        "tokenId": "0x01",
        "symbol": "USDT",
        "decimals": 6,
        "contractAddress": "0xdAC17F958D2ee523a2206206994597C13D831ec7"
      },
      {
        "tokenId": "0x02",
        "symbol": "USDC",
        "decimals": 6,
        "contractAddress": "0xA0b86a33E6441b8435b662f98137B0b665D2b5C2"
      },
      {
        "tokenId": "0x03",
        "symbol": "WETH",
        "decimals": 18,
        "contractAddress": "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2"
      }
    ]
  },
  "message": "成功生成新的充值地址",
  "timestamp": 1703123456789
}
```

**TRON地址生成示例**：

```json
{
  "success": true,
  "data": {
    "depositAddress": "TYRr6FWNjMEa1gXyGKJYCVF7vX8zYM7C2Z",
    "validTime": null,
    "addressId": 12346,
    "chainId": "195",
    "supportedTokens": [
      {
        "tokenId": "0x01",
        "symbol": "USDT",
        "decimals": 6,
        "contractAddress": "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t"
      }
    ]
  },
  "message": "成功生成新的充值地址",
  "timestamp": 1703123456789
}
```

### 响应字段说明

| 字段名               | 类型        | 说明                                         |
| -------------------- | ----------- | -------------------------------------------- |
| success              | boolean     | 请求是否成功                                 |
| data.depositAddress  | string      | 生成的充值地址，格式根据链类型而定           |
| data.validTime       | string/null | 地址有效期（当前版本为null，表示无到期限制） |
| data.addressId       | integer     | 地址记录ID                                   |
| data.chainId         | string      | 区块链网络ID                                 |
| data.supportedTokens | array       | 该地址支持的通证列表                         |
| message              | string      | 操作结果说明                                 |
| timestamp            | integer     | 响应时间戳（毫秒）                           |

### 错误响应

**参数错误 (400)**：

```json
{
  "success": false,
  "errorCode": 10001,
  "message": "不支持的区块链网络ID",
  "timestamp": 1703123456789
}
```

**API密钥错误 (401)**：

```json
{
  "success": false,
  "message": "API密钥无效或已禁用",
  "timestamp": 1703123456789
}
```

**企业账户禁用 (403)**：

```json
{
  "success": false,
  "message": "企业账户已禁用",
  "timestamp": 1703123456789
}
```

**服务器错误 (500)**：

```json
{
  "success": false,
  "errorCode": 30002,
  "message": "服务器内部错误",
  "timestamp": 1703123456789
}
```

---

## 2.2 提现申请

### 接口信息

- **路径**: `POST /withdrawal/request`
- **标签**: 提现相关接口
- **说明**: 为B端用户创建提现申请。企业必须先将资金转入提现池，再发起提现申请。Paymaster系统将通过隐私转账技术将资金转到目标地址。

### 提现流程说明

**完整提现流程**：

1. **查询地址池**: 调用 `GET /management/address-pools/{chainId}` 获取提现池地址
2. **转入资金**: 企业将资金转入对应链的提现池地址
3. **发起提现申请**: 调用本接口创建提现申请
4. **隐私转账**: 系统自动通过隐私转账将资金转到目标地址
5. **隐私保护**: 目标地址无法追溯资金的实际来源

**重要提醒**：

- 企业必须先将足够的资金转入提现池
- 系统会验证提现池余额是否足够支付提现金额+手续费
- 通过隐私转账技术，保护企业资金来源隐私

### 费用计算

- 百分比费用：(system_percent + proxy_percent) / 10000 * amount
- 固定费用：fixed_fee
- 总手续费：百分比费用 + 固定费用
- 预估到账金额：amount - 总手续费

### 参数验证

- UID必须为字母或数字组合
- amount必须为正整数字符串
- targetAddress必须是有效的区块链地址，格式需与chainId指定的网络匹配
- chainId必填，明确指定目标区块链网络
- tokenId必填，使用统一的十六进制标识符
- orderNo必须为字母、数字组合

### 请求参数

| 参数名        | 类型   | 必填 | 说明                                                                                                                                                                                                                                       |
| ------------- | ------ | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| uid           | string | ✓   | 用户唯一标识符，只能包含字母和数字，最长100字符                                                                                                                                                                                            |
| targetAddress | string | ✓   | 用户提现目标地址，必须是有效的区块链地址：`<br>`- EVM地址：以0x开头的42字符地址（用于Ethereum、BSC等）`<br>`- TRON地址：以T开头的34字符地址`<br>`- Bitcoin地址：1、3或bc1开头的比特币地址`<br>`地址格式必须与chainId指定的网络匹配 |
| amount        | string | ✓   | 提现金额，必须为正整数字符串（18位小数精度）：`<br>`- 例如USDT：1000000000000000000 表示 1 USDT`<br>`- 例如WETH：500000000000000000 表示 0.5 WETH`<br>`- 系统自动转换为目标链的原生小数位格式`<br>`- 不支持小数点格式              |
| chainId       | string | ✓   | 目标区块链网络ID（SLIP44标准），必填参数，用户必须明确指定提现到哪个网络：`<br>`- "60": Ethereum主网`<br>`- "714": BSC主网`<br>`- "195": TRON主网`<br>`- "0": Bitcoin主网`<br>`注意：targetAddress格式必须与所选网络匹配         |
| tokenId       | string | ✓   | 通证标识符，使用统一的十六进制标识符：`<br>`- 0x01: USDT`<br>`- 0x02: USDC`<br>`- 0x03: WETH`<br>`- 0x04: wBTC                                                                                                                     |
| orderId       | string | ✓   | B端用户提现订单号，用于标识B端用户系统的提现请求，只能包含字母和数字，最长100字符                                                                                                                                                          |
| remark        | string | -    | 提现备注信息，可选字段，最长500字符                                                                                                                                                                                                        |

### 请求示例

  **BSC测试网BNB提现（0.05 BNB）**：

  ```json
  {
    "uid": "withdrawaluser001",
    "targetAddress": "0x742d35Cc6634C0532925a3b8D000000000000001",
    "amount": "50000000000000000",
    "chainId": "97",
    "tokenId": "0x01",
    "orderId": "ORDER1757184370806",
    "remark": "用户提现申请"
  }
  ```

  **BSC主网BNB提现（0.5 BNB）**：

  ```json
  {
    "uid": "withdrawaluser001",
    "targetAddress": "0x742d35Cc6634C0532925a3b8D000000000000001",
    "amount": "500000000000000000",
    "chainId": "714",
    "tokenId": "0x01",
    "orderId": "ORDER1757006870322"
  }
  ```

**TRON USDT提现（25 USDT）**：

```json
{
  "uid": "user67890",
  "targetAddress": "TYRr6FWNjMEa1gXyGKJYCVF7vX8zYM7C2Z",
  "amount": "25000000000000000000",
  "chainId": "195",
  "tokenId": "0x01",
  "orderId": "ORDER20241201003"
}
```

**Ethereum WETH提现（0.5 WETH）**：

```json
{
  "uid": "user99999",
  "targetAddress": "0x742d35Cc6565C42c2b50f2F3B96F67a92D4dE0D7",
  "amount": "500000000000000000",
  "chainId": "60",
  "tokenId": "0x03",
  "orderId": "ORDER20241201004"
}
```

### 响应格式

**成功响应 (200)**：

```json
{
  "success": true,
  "data": {
    "withdrawalId": "01HJQM7K8P9Q2R3S4T5U6V7W8X",
    "estimateAmount": "97500000"
  },
  "message": "请求成功",
  "timestamp": 1703123456789
}
```

### 响应字段说明

| 字段名              | 类型    | 说明                                   |
| ------------------- | ------- | -------------------------------------- |
| success             | boolean | 请求是否成功                           |
| data.withdrawalId   | string  | 提现申请唯一ID（UUIDv7格式）           |
| data.estimateAmount | string  | 预估到账金额（扣除手续费后的最小单位） |
| message             | string  | 操作结果说明                           |
| timestamp           | integer | 响应时间戳（毫秒）                     |

### 错误响应

**参数错误 (400)**：

```json
{
  "success": false,
  "errorCode": 10001,
  "message": "tokenId参数错误或不支持该通证类型",
  "timestamp": 1703123456789
}
```

**地址格式错误**：

```json
{
  "success": false,
  "errorCode": 20002,
  "message": "目标地址格式不正确",
  "timestamp": 1703123456789
}
```

**金额不足**：

```json
{
  "success": false,
  "errorCode": 10005,
  "message": "提现金额不足以支付手续费",
  "timestamp": 1703123456789
}
```

---

---

## 2.3 创建支付订单

### 接口信息

- **路径**: `POST /order/create`
- **标签**: 订单相关接口
- **说明**: 企业创建支付订单，系统监听指定用户的钱包地址，当收到支付时自动通知企业。

### 订单监听机制

**工作流程**：

1. **创建订单**: 企业发起订单请求，指定UID、金额、支持链等信息
2. **立即响应**: 系统立即返回success，表示订单已创建并开始监听
3. **地址监听**: 系统监听用户在指定链上的专属钱包地址
4. **支付检测**: 当检测到符合条件的转账时，验证金额和通证类型
5. **支付通知**: 通过Webhook推送带有order_id的支付成功通知
6. **订单完成**: 企业根据链信息和交易哈希验证支付完成情况

**核心特性**：

- **多链支持**: 可指定多个区块链网络，用户可选择任意支持的链进行支付
- **实时监听**: 系统实时监听用户钱包地址的转账情况
- **自动验证**: 自动验证支付金额、通证类型是否符合订单要求
- **超时处理**: 支持订单超时自动取消机制
- **精准通知**: 支付成功后立即推送包含完整链信息的通知

### 请求参数

| 参数名          | 类型    | 必填 | 说明                                                                                           |
| --------------- | ------- | ---- | ---------------------------------------------------------------------------------------------- |
| orderId         | string  | ✓   | 企业订单ID，用于标识订单，最长100字符                                                          |
| uid             | string  | ✓   | 用户唯一标识符，只能包含字母和数字，最长100字符                                                |
| orderDetails    | object  | ✓   | 订单详细信息                                                                                   |
| requestAmount   | string  | ✓   | 请求支付金额（18位小数精度），如"1000000000000000000"表示1USDT，系统自动转换为目标链的原生精度 |
| tokenId         | string  | ✓   | 支付通证类型：0x01(USDT)、0x02(USDC)、0x03(WETH)、0x04(wBTC)                                   |
| supportedChains | array   | ✓   | 支持的区块链网络ID数组（SLIP44标准），如["60", "714", "195"]                                   |
| timeoutMinutes  | integer | ✓   | 订单超时时间（分钟），超时后自动取消，最大1440分钟（24小时）                                   |
| remark          | string  | -    | 订单备注信息，最长500字符                                                                      |

#### orderDetails 对象结构

| 参数名      | 类型    | 必填 | 说明                   |
| ----------- | ------- | ---- | ---------------------- |
| title       | string  | ✓   | 订单标题，最长200字符  |
| description | string  | -    | 订单描述，最长1000字符 |
| *           | any     | -    | 其他自定义字段（可选） |

**说明**：`orderDetails`是一个自由格式的对象，企业可以根据业务需要添加任意字段。系统会原样存储并在Webhook通知中返回。

### 请求示例

**创建支付订单示例**：

```json
{
  "orderId": "ORDER_20241220_001",
  "uid": "user12345",
  "orderDetails": {
    "title": "商品订单"
  },
  "requestAmount": "50000000000000000",
  "tokenId": "0x01",
  "supportedChains": ["714"],
  "timeoutMinutes": 30
}
```

### 响应格式

**成功响应 (200)**：

```json
{
  "success": true,
  "data": {
    "orderId": "ORDER_20241220_001",
    "orderStatus": "pending",
    "uid": "user12345",
    "requestAmount": "10000000000000000000",
    "tokenId": "0x01",
    "tokenSymbol": "USDT",
    "supportedChains": [
      {
        "chainId": "60",
        "chainName": "Ethereum主网",
        "walletAddress": "0x1234567890123456789012345678901234567890"
      },
      {
        "chainId": "714", 
        "chainName": "BSC主网",
        "walletAddress": "0x1234567890123456789012345678901234567890"
      },
      {
        "chainId": "195",
        "chainName": "TRON主网", 
        "walletAddress": "TUser123456789012345678901234"
      }
    ],
    "createdAt": "2024-12-20T10:00:00Z",
    "expiresAt": "2024-12-20T10:30:00Z",
    "monitoringStatus": "active"
  },
  "message": "订单创建成功，开始监听支付",
  "timestamp": 1703123456789
}
```

### 响应字段说明

| 字段名                | 类型    | 说明                                     |
| --------------------- | ------- | ---------------------------------------- |
| success               | boolean | 请求是否成功                             |
| data.orderId          | string  | 订单ID                                   |
| data.orderStatus      | string  | 订单状态：pending/paid/expired/cancelled |
| data.uid              | string  | 用户ID                                   |
| data.requestAmount    | string  | 请求金额                                 |
| data.tokenId          | string  | 通证ID                                   |
| data.tokenSymbol      | string  | 通证符号                                 |
| data.supportedChains  | array   | 支持的区块链及对应的用户钱包地址         |
| data.createdAt        | string  | 订单创建时间                             |
| data.expiresAt        | string  | 订单过期时间                             |
| data.monitoringStatus | string  | 监听状态：active/stopped                 |
| message               | string  | 操作结果说明                             |
| timestamp             | integer | 响应时间戳（毫秒）                       |

### 支付成功通知

当用户完成支付后，系统会通过Webhook发送专门的支付成功通知：

**通知数据格式**：

```json
{
  "eventType": "order_payment",
  "timestamp": "2024-12-20T10:15:00.000Z",
  "data": {
    "orderNo": "ORDER_20241220_001",
    "orderDetails": {
      "title": "商品订单"
    },
    "expectedAmount": "10000000000000000000",
    "actualAmount": "10000000000000000000",
    "paidAt": "2024-12-20T10:15:00.000Z",
    "uid": "user12345",
    "txHash": "0xabc123def456ghi789jkl012mno345pqr678stu901vwx234yzab567cdef890",
    "tokenSymbol": "USDT",
    "chainId": "97",
    "fromAddress": "0x9876543210987654321098765432109876543210",
    "userWalletAddress": "0x1234567890123456789012345678901234567890",
    "confirmations": 12,
    "confirmedAt": "2024-12-20T10:15:00.000Z"
  }
}
```

### 错误响应

**参数错误 (400)**：

```json
{
  "success": false,
  "errorCode": 10001,
  "message": "订单ID格式错误或已存在",
  "timestamp": 1703123456789
}
```

**用户不存在 (404)**：

```json
{
  "success": false,
  "errorCode": 20001,
  "message": "指定UID的用户钱包地址不存在",
  "timestamp": 1703123456789
}
```

**不支持的链 (400)**：

```json
{
  "success": false,
  "errorCode": 10006,
  "message": "指定的区块链网络不支持",
  "timestamp": 1703123456789
}
```

---

# 三、查询类接口 🔍

查询类接口用于查询各类状态和记录信息。

## 3.1 查询企业地址池

### 接口信息

- **路径**: `GET /management/address-pools/{chainId}`
- **说明**: 查询企业在指定区块链上的地址池信息，包括收款池地址和提现池地址。

### 重要说明

- 每个企业在每条链上都有收款池和提现池地址
- 地址池在企业创建时自动生成
- 收款池用于接收用户充值，提现池用于企业提现中转
- 系统通过隐私转账技术保护提现资金来源隐私

### 路径参数

| 参数名  | 类型   | 必填 | 说明                                                                                                                                |
| ------- | ------ | ---- | ----------------------------------------------------------------------------------------------------------------------------------- |
| chainId | string | ✓   | 区块链网络ID（SLIP44标准）：`<br>`- "60": Ethereum主网`<br>`- "714": BSC主网`<br>`- "195": TRON主网`<br>`- "0": Bitcoin主网 |

### 请求示例

**查询Ethereum地址池**：

```http
GET /management/address-pools/60
```

**查询BSC地址池**：

```http
GET /management/address-pools/714
```

**查询TRON地址池**：

```http
GET /management/address-pools/195
```

### 响应格式

**成功响应 (200)**：

**Ethereum地址池信息**：

```json
{
  "success": true,
  "data": {
    "chainId": "60",
    "chainName": "Ethereum主网",
    "addressType": "EVM",
    "userWallets": {
      "description": "用户专属钱包地址，每个UID对应一个地址",
      "usage": "user_deposit",
      "totalAddresses": 15,
      "activeAddresses": 12,
      "lastGeneratedAt": "2024-12-20T10:00:00Z",
      "autoCollectionEnabled": true
    },
    "depositPool": {
      "poolAddress": "0x1234567890123456789012345678901234567890",
      "description": "收款池地址，用于归集所有用户钱包资产",
      "usage": "collection_target",
      "totalCollected": "150000000000",
      "lastCollectionAt": "2024-12-20T15:00:00Z"
    },
    "withdrawalPool": {
      "poolAddress": "0x9876543210987654321098765432109876543210",
      "description": "提现池地址，用于企业资金中转",
      "usage": "withdrawal",
      "balance": {
        "0x01": "50000000000",
        "0x02": "25000000000",
        "0x03": "1000000000000000000"
      },
      "lastUpdatedAt": "2024-12-20T15:30:00Z"
    },
    "supportedTokens": [
      {
        "tokenId": "0x01",
        "symbol": "USDT",
        "decimals": 6,
        "contractAddress": "0xdAC17F958D2ee523a2206206994597C13D831ec7"
      },
      {
        "tokenId": "0x02",
        "symbol": "USDC",
        "decimals": 6,
        "contractAddress": "0xA0b86a33E6441b8435b662f98137B0b665D2b5C2"
      },
      {
        "tokenId": "0x03",
        "symbol": "WETH",
        "decimals": 18,
        "contractAddress": "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2"
      }
    ],
    "createdAt": "2024-12-01T10:00:00Z",
    "status": "active"
  },
  "message": "查询成功",
  "timestamp": 1703123456789
}
```

**TRON地址池信息**：

```json
{
  "success": true,
  "data": {
    "chainId": "195",
    "chainName": "TRON主网",
    "addressType": "TRON",
    "userWallets": {
      "description": "用户专属钱包地址，每个UID对应一个地址",
      "usage": "user_deposit",
      "totalAddresses": 8,
      "activeAddresses": 6,
      "lastGeneratedAt": "2024-12-20T10:00:00Z",
      "autoCollectionEnabled": true
    },
    "depositPool": {
      "poolAddress": "TDeposit123456789012345678901234",
      "description": "收款池地址，用于归集所有用户钱包资产",
      "usage": "collection_target",
      "totalCollected": "80000000000",
      "lastCollectionAt": "2024-12-20T15:00:00Z"
    },
    "withdrawalPool": {
      "poolAddress": "TWithdraw123456789012345678901234",
      "description": "提现池地址，用于企业资金中转",
      "usage": "withdrawal",
      "balance": {
        "0x01": "30000000000"
      },
      "lastUpdatedAt": "2024-12-20T15:30:00Z"
    },
    "supportedTokens": [
      {
        "tokenId": "0x01",
        "symbol": "USDT",
        "decimals": 6,
        "contractAddress": "TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t"
      }
    ],
    "createdAt": "2024-12-01T10:00:00Z",
    "status": "active"
  },
  "message": "查询成功",
  "timestamp": 1703123456789
}
```

### 响应字段说明

| 字段名                                 | 类型    | 说明                        |
| -------------------------------------- | ------- | --------------------------- |
| success                                | boolean | 请求是否成功                |
| data.chainId                           | string  | 区块链网络ID                |
| data.chainName                         | string  | 区块链网络名称              |
| data.addressType                       | string  | 地址类型：EVM/TRON/Bitcoin  |
| data.userWallets                       | object  | 用户钱包地址信息            |
| data.userWallets.totalAddresses        | integer | 已生成的用户钱包地址总数    |
| data.userWallets.activeAddresses       | integer | 有余额的活跃地址数量        |
| data.userWallets.lastGeneratedAt       | string  | 最后生成地址时间            |
| data.userWallets.autoCollectionEnabled | boolean | 是否启用自动归集            |
| data.depositPool                       | object  | 收款池信息                  |
| data.depositPool.poolAddress           | string  | 收款池地址                  |
| data.depositPool.totalCollected        | string  | 累计归集金额                |
| data.depositPool.lastCollectionAt      | string  | 最后归集时间                |
| data.withdrawalPool                    | object  | 提现池信息                  |
| data.withdrawalPool.poolAddress        | string  | 提现池地址                  |
| data.withdrawalPool.balance            | object  | 提现池各通证余额            |
| data.withdrawalPool.lastUpdatedAt      | string  | 最后更新时间                |
| data.supportedTokens                   | array   | 该链支持的通证列表          |
| data.createdAt                         | string  | 地址池创建时间              |
| data.status                            | string  | 地址池状态：active/inactive |
| message                                | string  | 操作结果说明                |
| timestamp                              | integer | 响应时间戳（毫秒）          |

### 错误响应

**不支持的链ID (400)**：

```json
{
  "success": false,
  "errorCode": 10001,
  "message": "不支持的区块链网络ID",
  "timestamp": 1703123456789
}
```

**地址池不存在 (404)**：

```json
{
  "success": false,
  "errorCode": 20001,
  "message": "企业地址池不存在",
  "timestamp": 1703123456789
}
```

---

## 3.2 查询订单状态

### 接口信息

- **路径**: `GET /order/status/{orderId}`
- **说明**: 查询支付订单的当前状态和支付详情

### 路径参数

| 参数名  | 类型   | 必填 | 说明                    |
| ------- | ------ | ---- | ----------------------- |
| orderId | string | ✓   | 企业订单ID，最长100字符 |

### 请求示例

```http
GET /order/status/ORDER_20241220_001
```

### 响应格式

**订单待支付状态**：

```json
{
  "success": true,
  "data": {
    "orderId": "ORDER_20241220_001",
    "orderStatus": "pending",
    "uid": "user12345",
    "orderDetails": {
      "title": "商品订单"
    },
    "requestAmount": "10000000",
    "tokenId": "0x01",
    "tokenSymbol": "USDT",
    "supportedChains": [
      {
        "chainId": "60",
        "chainName": "Ethereum主网",
        "walletAddress": "0x1234567890123456789012345678901234567890"
      }
    ],
    "paymentInfo": null,
    "createdAt": "2024-12-20T10:00:00Z",
    "expiresAt": "2024-12-20T10:30:00Z",
    "monitoringStatus": "active"
  },
  "message": "订单查询成功",
  "timestamp": 1703123456789
}
```

**订单已支付状态**：

```json
{
  "success": true,
  "data": {
    "orderId": "ORDER_20241220_001",
    "orderStatus": "paid",
    "uid": "user12345",
    "orderDetails": {
      "title": "商品订单"
    },
    "requestAmount": "10000000",
    "tokenId": "0x01",
    "tokenSymbol": "USDT",
    "paymentInfo": {
      "paidAmount": "10000000",
      "chainId": "60",
      "chainName": "Ethereum主网",
      "txHash": "0xabc123def456ghi789jkl012mno345pqr678stu901vwx234yzab567cdef890",
      "blockHeight": 18500000,
      "confirmations": 12,
      "fromAddress": "0x9876543210987654321098765432109876543210",
      "toAddress": "0x1234567890123456789012345678901234567890",
      "paidAt": "2024-12-20T10:15:00Z"
    },
    "createdAt": "2024-12-20T10:00:00Z",
    "expiresAt": "2024-12-20T10:30:00Z",
    "monitoringStatus": "completed"
  },
  "message": "订单查询成功",
  "timestamp": 1703123456789
}
```

**订单已过期状态**：

```json
{
  "success": true,
  "data": {
    "orderId": "ORDER_20241220_001",
    "orderStatus": "expired",
    "uid": "user12345",
    "orderDetails": {
      "title": "商品订单"
    },
    "requestAmount": "10000000",
    "tokenId": "0x01",
    "tokenSymbol": "USDT",
    "paymentInfo": null,
    "createdAt": "2024-12-20T10:00:00Z",
    "expiresAt": "2024-12-20T10:30:00Z",
    "expiredAt": "2024-12-20T10:30:00Z",
    "monitoringStatus": "stopped"
  },
  "message": "订单查询成功",
  "timestamp": 1703123456789
}
```

### 响应字段说明

| 字段名                         | 类型    | 说明                                     |
| ------------------------------ | ------- | ---------------------------------------- |
| success                        | boolean | 请求是否成功                             |
| data.orderId                   | string  | 订单ID                                   |
| data.orderStatus               | string  | 订单状态：pending/paid/expired/cancelled |
| data.uid                       | string  | 用户ID                                   |
| data.orderDetails              | object  | 订单详细信息                             |
| data.requestAmount             | string  | 请求支付金额                             |
| data.tokenId                   | string  | 通证ID                                   |
| data.tokenSymbol               | string  | 通证符号                                 |
| data.supportedChains           | array   | 支持的区块链（pending状态时返回）        |
| data.paymentInfo               | object  | 支付信息（paid状态时返回）               |
| data.paymentInfo.paidAmount    | string  | 实际支付金额                             |
| data.paymentInfo.chainId       | string  | 支付使用的区块链                         |
| data.paymentInfo.txHash        | string  | 交易哈希                                 |
| data.paymentInfo.blockHeight   | integer | 区块高度                                 |
| data.paymentInfo.confirmations | integer | 确认数                                   |
| data.paymentInfo.paidAt        | string  | 支付时间                                 |
| data.createdAt                 | string  | 订单创建时间                             |
| data.expiresAt                 | string  | 订单过期时间                             |
| data.monitoringStatus          | string  | 监听状态：active/completed/stopped       |
| message                        | string  | 操作结果说明                             |
| timestamp                      | integer | 响应时间戳（毫秒）                       |

### 错误响应

**订单不存在 (404)**：

```json
{
  "success": false,
  "errorCode": 20001,
  "message": "指定的订单不存在",
  "timestamp": 1703123456789
}
```

---

## 3.3 查询提现申请状态

### 接口信息

- **路径**: `GET /withdrawal/status/{uid}/{id}`
- **标签**: 提现相关接口
- **说明**: 查询指定提现申请的当前状态和错误信息。

### 安全验证

- 同时验证uid、enterprise_id和request_id三重条件
- 确保企业只能查询自己的提现申请

### 状态说明

- 0: 待处理
- 1: 处理中
- 2: 已完成
- 3: 失败

### 路径参数

| 参数名 | 类型   | 必填 | 说明                                              |
| ------ | ------ | ---- | ------------------------------------------------- |
| uid    | string | ✓   | 用户唯一标识符，只能包含字母和数字，最长100字符   |
| id     | string | ✓   | 提现申请ID（request_id），UUIDv7格式，最长100字符 |

### 请求示例

```http
GET /withdrawal/status/user12345/01HJQM7K8P9Q2R3S4T5U6V7W8X
```

### 响应格式

**成功响应 (200)**：

**待处理状态**：

```json
{
  "success": true,
  "data": {
    "status": 0,
    "statusText": "待处理",
    "errorMessage": null
  },
  "message": "查询成功",
  "timestamp": 1703123456789
}
```

**处理中状态**：

```json
{
  "success": true,
  "data": {
    "status": 1,
    "statusText": "处理中",
    "errorMessage": null
  },
  "message": "查询成功",
  "timestamp": 1703123456789
}
```

**已完成状态**：

```json
{
  "success": true,
  "data": {
    "status": 2,
    "statusText": "已完成",
    "errorMessage": null
  },
  "message": "查询成功",
  "timestamp": 1703123456789
}
```

**失败状态**：

```json
{
  "success": true,
  "data": {
    "status": 3,
    "statusText": "失败",
    "errorMessage": "余额不足"
  },
  "message": "查询成功",
  "timestamp": 1703123456789
}
```

### 响应字段说明

| 字段名            | 类型        | 说明                                               |
| ----------------- | ----------- | -------------------------------------------------- |
| success           | boolean     | 请求是否成功                                       |
| data.status       | integer     | 提现状态码（0=待处理, 1=处理中, 2=已完成, 3=失败） |
| data.statusText   | string      | 状态描述                                           |
| data.errorMessage | string/null | 错误信息（仅在失败时有值）                         |
| message           | string      | 操作结果说明                                       |
| timestamp         | integer     | 响应时间戳（毫秒）                                 |

### 错误响应

**参数错误 (400)**：

```json
{
  "success": false,
  "errorCode": 10001,
  "message": "uid参数错误",
  "timestamp": 1703123456789
}
```

**提现申请不存在 (404)**：

```json
{
  "success": false,
  "errorCode": 20001,
  "message": "提现申请不存在",
  "timestamp": 1703123456789
}
```

## 3.4 查询充值记录

### 接口信息

- **路径**: `GET /management/deposit-records`
- **说明**: 查询企业的充值记录，支持分页和筛选

### 请求参数

| 参数名    | 类型    | 必填 | 说明                               |
| --------- | ------- | ---- | ---------------------------------- |
| uid       | string  | -    | 用户ID筛选                         |
| tokenId   | string  | -    | 通证类型筛选                       |
| chainId   | string  | -    | 链ID筛选                           |
| status    | string  | -    | 状态筛选：pending/confirmed/failed |
| startTime | string  | -    | 开始时间（ISO 8601格式）           |
| endTime   | string  | -    | 结束时间（ISO 8601格式）           |
| page      | integer | -    | 页码，默认1                        |
| pageSize  | integer | -    | 每页数量，默认20，最大100          |

### 请求示例

```http
GET /management/deposit-records?uid=user123&tokenId=0x01&page=1&pageSize=20
```

### 响应示例

```json
{
  "success": true,
  "data": {
    "records": [
      {
        "recordId": "dep_123456789",
        "uid": "user123",
        "tokenId": "0x01",
        "tokenSymbol": "USDT",
        "chainId": "60",
        "depositAddress": "0x1234567890123456789012345678901234567890",
        "amount": "1000000000",
        "txHash": "0xabcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890",
        "blockHeight": 18500000,
        "confirmations": 12,
        "status": "confirmed",
        "createdAt": "2024-12-20T10:30:00Z",
        "confirmedAt": "2024-12-20T10:35:00Z"
      }
    ],
    "pagination": {
      "page": 1,
      "pageSize": 20,
      "total": 150,
      "totalPages": 8
    }
  },
  "message": "查询成功",
  "timestamp": 1703123456789
}
```

## 3.5 查询提现记录

### 接口信息

- **路径**: `GET /management/withdrawal-records`
- **说明**: 查询企业的提现记录，支持分页和筛选

### 请求参数

| 参数名    | 类型    | 必填 | 说明                                        |
| --------- | ------- | ---- | ------------------------------------------- |
| uid       | string  | -    | 用户ID筛选                                  |
| tokenId   | string  | -    | 通证类型筛选                                |
| chainId   | string  | -    | 链ID筛选                                    |
| status    | integer | -    | 状态筛选：0=待处理,1=处理中,2=已完成,3=失败 |
| orderNo   | string  | -    | B端用户订单号筛选                           |
| startTime | string  | -    | 开始时间（ISO 8601格式）                    |
| endTime   | string  | -    | 结束时间（ISO 8601格式）                    |
| page      | integer | -    | 页码，默认1                                 |
| pageSize  | integer | -    | 每页数量，默认20，最大100                   |

### 请求示例

```http
GET /management/withdrawal-records?status=2&startTime=2024-12-01T00:00:00Z&endTime=2024-12-31T23:59:59Z
```

### 响应示例

```json
{
  "success": true,
  "data": {
    "records": [
      {
        "withdrawalId": "01HJQM7K8P9Q2R3S4T5U6V7W8X",
        "uid": "user123",
        "tokenId": "0x01",
        "tokenSymbol": "USDT",
        "chainId": "60",
        "targetAddress": "0x742d35Cc6565C42c2b50f2F3B96F67a92D4dE0D7",
        "amount": "100000000",
        "fee": "2500000",
        "actualAmount": "97500000",
        "orderNo": "ORDER20241201001",
        "txHash": "0xdef123456789abcdef123456789abcdef123456789abcdef123456789abcdef12",
        "status": 2,
        "statusText": "已完成",
        "errorMessage": null,
        "createdAt": "2024-12-20T10:30:00Z",
        "completedAt": "2024-12-20T10:45:00Z",
        "remark": "用户提现到外部钱包"
      }
    ],
    "pagination": {
      "page": 1,
      "pageSize": 20,
      "total": 85,
      "totalPages": 5
    }
  },
  "message": "查询成功",
  "timestamp": 1703123456789
}
```

## 3.6 查询自动归集配置

### 接口信息

- **路径**: `GET /management/auto-collection-config`
- **说明**: 查询当前的自动归集配置

### 响应示例

```json
{
  "success": true,
  "data": {
    "configId": "collection_config_789",
    "enabled": true,
    "targetAddress": "0x9876543210987654321098765432109876543210",
    "strategies": [
      {
        "strategyId": "strategy_001",
        "tokenId": "0x01",
        "tokenSymbol": "USDT",
        "chainId": "60",
        "chainName": "Ethereum主网",
        "amountThreshold": "10000000000",
        "timeThreshold": 48,
        "minAmount": "100000000",
        "priority": 1,
        "status": "active"
      }
    ],
    "statistics": {
      "totalCollected": "500000000000",
      "lastExecutionTime": "2024-12-20T12:00:00Z",
      "nextExecutionTime": "2024-12-20T14:00:00Z"
    }
  },
  "message": "查询成功",
  "timestamp": 1703123456789
}
```

## 3.7 查询归集记录

### 接口信息

- **路径**: `GET /management/collection-records`
- **说明**: 查询自动归集执行记录

### 请求参数

| 参数名    | 类型    | 必填 | 说明                             |
| --------- | ------- | ---- | -------------------------------- |
| tokenId   | string  | -    | 通证类型筛选                     |
| chainId   | string  | -    | 链ID筛选                         |
| status    | string  | -    | 状态筛选：pending/success/failed |
| startTime | string  | -    | 开始时间（ISO 8601格式）         |
| endTime   | string  | -    | 结束时间（ISO 8601格式）         |
| page      | integer | -    | 页码，默认1                      |
| pageSize  | integer | -    | 每页数量，默认20，最大100        |

### 响应示例

```json
{
  "success": true,
  "data": {
    "records": [
      {
        "collectionId": "col_123456789",
        "strategyId": "strategy_001",
        "tokenId": "0x01",
        "tokenSymbol": "USDT",
        "chainId": "60",
        "fromAddress": "0x1234567890123456789012345678901234567890",
        "toAddress": "0x9876543210987654321098765432109876543210",
        "amount": "15000000000",
        "fee": "21000000000000000",
        "txHash": "0xabc123def456ghi789jkl012mno345pqr678stu901vwx234yzab567cdef890",
        "status": "success",
        "triggerReason": "amount_threshold",
        "executedAt": "2024-12-20T12:00:00Z",
        "confirmedAt": "2024-12-20T12:05:00Z"
      }
    ],
    "pagination": {
      "page": 1,
      "pageSize": 20,
      "total": 45,
      "totalPages": 3
    }
  },
  "message": "查询成功",
  "timestamp": 1703123456789
}
```

## 3.8 查询转账记录

### 接口信息

- **路径**: `GET /management/transfer-records`
- **说明**: 查询企业的转账记录，包括自动归集转账和手动转账。B端用户只能查询自己企业的记录，SaaS管理员可以查询所有企业的记录。

### 权限说明

- **B端用户**: 需要API Key认证，只能查询自己企业的转账记录
- **SaaS管理员**: 需要管理员Token认证，可以查询所有企业的转账记录

### 请求参数

| 参数名       | 类型    | 必填 | 说明                                                    |
| ------------ | ------- | ---- | ------------------------------------------------------- |
| enterpriseId | string  | -    | 企业ID筛选（仅管理员可用，B端用户自动使用当前企业ID）   |
| uid          | string  | -    | 用户ID筛选                                              |
| orderNo      | string  | -    | 订单号筛选                                              |
| tokenId      | string  | -    | 通证类型筛选：0x01(USDT)、0x02(USDC)、0x03(WETH)等     |
| chainId      | string  | -    | 链ID筛选：60(Ethereum)、714(BSC)、195(TRON)等          |
| status       | string  | -    | 状态筛选：pending/signature_verified/executing/completed/failed/cancelled |
| transferType | string  | -    | 转账类型筛选：collection/manual/batch                   |
| startTime    | string  | -    | 开始时间（ISO 8601格式）                                |
| endTime      | string  | -    | 结束时间（ISO 8601格式）                                |
| minAmount    | string  | -    | 最小金额筛选（18位小数精度）                            |
| maxAmount    | string  | -    | 最大金额筛选（18位小数精度）                            |
| page         | integer | -    | 页码，默认1                                             |
| pageSize     | integer | -    | 每页数量，默认20，最大100                               |

### 请求示例

**B端用户查询自己的转账记录**：

```http
GET /management/transfer-records?tokenId=0x01&status=completed&page=1&pageSize=20
X-PAYMASTER-APIKEY: your_api_key_here
X-PAYMASTER-TIMESTAMP: 1703123456789
X-PAYMASTER-NONCE: abc123def456ghi789
X-PAYMASTER-SIGNATURE: base64-encoded-signature
```

**管理员查询所有企业的转账记录**：

```http
GET /management/transfer-records?enterpriseId=550e8400-e29b-41d4-a716-446655440000&status=failed
X-ADMIN-TOKEN: your_admin_token_here
X-ADMIN-ROLE: super_admin
```

**管理员查询特定时间段的大额转账**：

```http
GET /management/transfer-records?minAmount=10000000000000000000000&startTime=2024-12-01T00:00:00Z&endTime=2024-12-31T23:59:59Z
X-ADMIN-TOKEN: your_admin_token_here
X-ADMIN-ROLE: super_admin
```

### 响应格式

**成功响应 (200)**：

```json
{
  "success": true,
  "data": {
    "records": [
      {
        "transferId": "transfer_123456789",
        "orderNo": "TXN_20241220_001",
        "enterpriseId": "550e8400-e29b-41d4-a716-446655440000",
        "enterpriseName": "示例科技有限公司",
        "uid": "user12345",
        "transferType": "collection",
        "tokenId": "0x01",
        "tokenSymbol": "USDT",
        "chainId": "60",
        "chainName": "Ethereum主网",
        "fromAddress": "0x1234567890123456789012345678901234567890",
        "toAddress": "0x9876543210987654321098765432109876543210",
        "requestAmount": "10000000000000000000000",
        "actualAmount": "9998500000000000000000",
        "feeAmount": "1500000000000000000",
        "zkpayDepositId": "zkpay_dep_456789",
        "zkpayCheckId": "zkpay_check_789012",
        "status": "completed",
        "statusText": "已完成",
        "createdAt": "2024-12-20T10:00:00Z",
        "signatureVerifiedAt": "2024-12-20T10:01:00Z",
        "executedAt": "2024-12-20T10:05:00Z",
        "completedAt": "2024-12-20T10:15:00Z",
        "txHash": "0xabc123def456ghi789jkl012mno345pqr678stu901vwx234yzab567cdef890",
        "blockNumber": 18500000,
        "confirmations": 12,
        "webhookSent": true,
        "webhookRetryCount": 0,
        "errorMessage": null,
        "remark": "自动归集转账"
      },
      {
        "transferId": "transfer_987654321",
        "orderNo": "TXN_20241220_002",
        "enterpriseId": "550e8400-e29b-41d4-a716-446655440000",
        "enterpriseName": "示例科技有限公司",
        "uid": "user67890",
        "transferType": "manual",
        "tokenId": "0x02",
        "tokenSymbol": "USDC",
        "chainId": "714",
        "chainName": "BSC主网",
        "fromAddress": "0xabcdefabcdefabcdefabcdefabcdefabcdefabcdef",
        "toAddress": "0xfedcbafedcbafedcbafedcbafedcbafedcbafedcba",
        "requestAmount": "5000000000000000000000",
        "actualAmount": "0",
        "feeAmount": "0",
        "zkpayDepositId": null,
        "zkpayCheckId": null,
        "status": "failed",
        "statusText": "失败",
        "createdAt": "2024-12-20T11:00:00Z",
        "signatureVerifiedAt": "2024-12-20T11:01:00Z",
        "executedAt": "2024-12-20T11:05:00Z",
        "completedAt": null,
        "txHash": null,
        "blockNumber": null,
        "confirmations": 0,
        "webhookSent": true,
        "webhookRetryCount": 3,
        "errorMessage": "ZKPay服务暂时不可用，请稍后重试",
        "remark": "手动转账失败"
      }
    ],
    "pagination": {
      "page": 1,
      "pageSize": 20,
      "total": 156,
      "totalPages": 8
    },
    "statistics": {
      "totalAmount": "850000000000000000000000",
      "totalFee": "12500000000000000000",
      "successCount": 142,
      "failedCount": 14,
      "successRate": "91.03%",
      "avgCompletionTime": "8.5分钟"
    }
  },
  "message": "查询成功",
  "timestamp": 1703123456789
}
```

### 响应字段说明

| 字段名                       | 类型        | 说明                                                          |
| ---------------------------- | ----------- | ------------------------------------------------------------- |
| success                      | boolean     | 请求是否成功                                                  |
| data.records                 | array       | 转账记录列表                                                  |
| data.records[].transferId    | string      | 转账记录唯一ID                                                |
| data.records[].orderNo       | string      | 转账订单号                                                    |
| data.records[].enterpriseId  | string      | 企业ID                                                        |
| data.records[].enterpriseName| string      | 企业名称（仅管理员查询时返回）                                |
| data.records[].uid           | string      | 用户ID                                                        |
| data.records[].transferType  | string      | 转账类型：collection(自动归集)/manual(手动)/batch(批量)       |
| data.records[].tokenId       | string      | 通证ID                                                        |
| data.records[].tokenSymbol   | string      | 通证符号                                                      |
| data.records[].chainId       | string      | 链ID                                                          |
| data.records[].chainName     | string      | 链名称                                                        |
| data.records[].fromAddress   | string      | 转出地址                                                      |
| data.records[].toAddress     | string      | 转入地址                                                      |
| data.records[].requestAmount | string      | 请求转账金额（18位小数精度）                                  |
| data.records[].actualAmount  | string      | 实际转账金额（18位小数精度）                                  |
| data.records[].feeAmount     | string      | 手续费金额（18位小数精度）                                    |
| data.records[].zkpayDepositId| string/null | ZKPay充值ID                                                   |
| data.records[].zkpayCheckId  | string/null | ZKPay支票ID                                                   |
| data.records[].status        | string      | 转账状态                                                      |
| data.records[].statusText    | string      | 状态描述                                                      |
| data.records[].createdAt     | string      | 创建时间                                                      |
| data.records[].signatureVerifiedAt | string/null | 签名验证时间                                           |
| data.records[].executedAt    | string/null | 执行时间                                                      |
| data.records[].completedAt   | string/null | 完成时间                                                      |
| data.records[].txHash        | string/null | 交易哈希                                                      |
| data.records[].blockNumber   | integer/null| 区块高度                                                      |
| data.records[].confirmations | integer     | 确认数                                                        |
| data.records[].webhookSent   | boolean     | 是否已发送Webhook通知                                         |
| data.records[].webhookRetryCount | integer | Webhook重试次数                                               |
| data.records[].errorMessage  | string/null | 错误信息（失败时）                                            |
| data.records[].remark        | string/null | 备注信息                                                      |
| data.pagination              | object      | 分页信息                                                      |
| data.pagination.page         | integer     | 当前页码                                                      |
| data.pagination.pageSize     | integer     | 每页数量                                                      |
| data.pagination.total        | integer     | 总记录数                                                      |
| data.pagination.totalPages   | integer     | 总页数                                                        |
| data.statistics              | object      | 统计信息                                                      |
| data.statistics.totalAmount  | string      | 总转账金额（18位小数精度）                                    |
| data.statistics.totalFee     | string      | 总手续费（18位小数精度）                                      |
| data.statistics.successCount | integer     | 成功转账数量                                                  |
| data.statistics.failedCount  | integer     | 失败转账数量                                                  |
| data.statistics.successRate  | string      | 成功率百分比                                                  |
| data.statistics.avgCompletionTime | string  | 平均完成时间                                                  |
| message                      | string      | 操作结果说明                                                  |
| timestamp                    | integer     | 响应时间戳（毫秒）                                            |

### 转账状态说明

| 状态值              | 状态描述     | 说明                                   |
| ------------------- | ------------ | -------------------------------------- |
| pending             | 待处理       | 转账订单已创建，等待签名验证           |
| signature_verified  | 签名已验证   | 签名验证通过，等待执行                 |
| executing           | 执行中       | 正在通过ZKPay执行转账                  |
| completed           | 已完成       | 转账成功完成，资金已到账               |
| failed              | 失败         | 转账失败，可能需要人工干预             |
| cancelled           | 已取消       | 转账订单被取消                         |

### 转账类型说明

| 类型值     | 类型描述   | 说明                                   |
| ---------- | ---------- | -------------------------------------- |
| collection | 自动归集   | 系统自动执行的资产归集转账             |
| manual     | 手动转账   | 管理员手动发起的转账                   |
| batch      | 批量转账   | 批量处理的多笔转账                     |

### 错误响应

**权限不足 (403)**：

```json
{
  "success": false,
  "errorCode": 40301,
  "message": "权限不足，无法查询指定企业的转账记录",
  "timestamp": 1703123456789
}
```

**参数错误 (400)**：

```json
{
  "success": false,
  "errorCode": 10001,
  "message": "时间范围参数错误，结束时间不能早于开始时间",
  "timestamp": 1703123456789
}
```

**企业不存在 (404)**：

```json
{
  "success": false,
  "errorCode": 20001,
  "message": "指定的企业不存在",
  "timestamp": 1703123456789
}
```

### 使用场景

**B端用户场景**：
- 查询自己企业的资产归集转账记录
- 监控转账状态和完成情况
- 分析转账费用和成功率
- 排查转账失败问题

**SaaS管理员场景**：
- 监控所有企业的转账活动
- 分析系统整体转账性能
- 排查跨企业转账问题
- 生成转账统计报告
- 审计高风险转账操作

### 性能优化建议

- **时间范围**: 建议查询时间范围不超过30天，避免查询超大数据集
- **分页查询**: 使用合适的分页大小，建议每页20-50条记录
- **索引优化**: 系统已对常用查询字段建立索引，提高查询性能
- **缓存机制**: 统计信息会被缓存5分钟，减少重复计算开销

---

# 四、管理类接口 ⚙️

管理类接口用于企业级管理功能和系统配置。

**说明**: 所有管理类接口已整合到配置类接口中，包括：

- 密钥管理 (1.1-1.2)
- Webhook配置 (1.3-1.4)
- 企业配置查询 (1.5)
- 自动归集策略配置 (1.6-1.8)

管理类接口主要用于系统初始化和运维管理，与配置类接口功能重叠，已统一归类。

---

# 错误码定义

## 参数错误类 (10xxx)

| 错误码 | 说明                                                                      |
| ------ | ------------------------------------------------------------------------- |
| 10001  | 请求参数错误（uid格式错误、必填参数缺失、tokenId不支持、chainId不支持等） |
| 10003  | 企业服务配置不存在                                                        |
| 10004  | 服务配置不存在                                                            |
| 10005  | 提现金额不足以支付手续费                                                  |
| 10006  | 不支持的链类型                                                            |
| 10007  | 无效的通证标识符                                                          |

## 业务错误类 (20xxx)

| 错误码 | 说明               |
| ------ | ------------------ |
| 20001  | 提现申请不存在     |
| 20002  | 目标地址格式不正确 |
| 20003  | 地址生成失败       |

## 认证授权错误类 (40xxx)

| 错误码 | 说明                         |
| ------ | ---------------------------- |
| 40101  | 缺少管理员认证Token          |
| 40102  | 管理员Token无效或已过期      |
| 40301  | 权限不足，需要相应管理员权限 |

## 系统错误类 (30xxx)

| 错误码 | 说明           |
| ------ | -------------- |
| 30002  | 服务器内部错误 |

---

# 附录

## Token ID 映射表

| Token ID | 通证符号 | 说明             |
| -------- | -------- | ---------------- |
| 0x01     | USDT     | 泰达币           |
| 0x02     | USDC     | USD Coin         |
| 0x03     | WETH     | Wrapped Ethereum |
| 0x04     | wBTC     | Wrapped Bitcoin  |

## Chain ID 映射表

| Chain ID | 网络名称     | 类型    | SLIP44编号    | 测试网Chain ID |
| -------- | ------------ | ------- | ------------- | -------------- |
| 60       | Ethereum主网 | EVM     | 60 (Ethereum) | 1              |
| 714      | BSC主网      | EVM     | 714 (BSC)     | 97             |
| 195      | TRON主网     | TRON    | 195 (TRON)    | -              |
| 0        | Bitcoin主网  | Bitcoin | 0 (Bitcoin)   | -              |

**重要说明**：
- **主网**: 使用SLIP44标准的Chain ID
- **测试网**: 使用EVM标准的Chain ID（BSC测试网使用97，以太坊测试网使用1）
- E2E测试环境使用BSC测试网，Chain ID为97

**说明**：

- 使用SLIP44标准确保与各种钱包和工具的兼容性
- 每个网络都有独立的Chain ID便于精确路由
- 系统内部会根据Chain ID路由到对应的网络

## 地址格式说明

- **EVM地址**: 以 `0x`开头的42字符十六进制地址
- **TRON地址**: 以 `T`开头的34字符Base58编码地址
- **Bitcoin地址**:
  - Legacy格式: 以 `1`开头
  - Script格式: 以 `3`开头
  - Bech32格式: 以 `bc1`开头

---

# 四、管理端接口 👨‍💼

管理端接口包含管理员认证、收款地址审批和审计日志查询等功能。

## 4.1 管理员登录

### 接口信息

- **路径**: `POST /admin/login`
- **说明**: 管理员用户名密码登录，获取认证Token
- **权限要求**: 无（公开接口）

### 请求参数

| 参数名   | 类型   | 必填 | 说明         |
| -------- | ------ | ---- | ------------ |
| username | string | 是   | 管理员用户名 |
| password | string | 是   | 管理员密码   |

### 请求示例

```http
POST /admin/login
Content-Type: application/json

{
  "username": "admin_zhang",
  "password": "SecurePassword123!"
}
```

### 响应示例

**成功响应 (200)**：

```json
{
  "success": true,
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "refreshToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "expiresAt": "2024-12-20T22:30:00Z",
    "admin": {
      "id": "admin_001",
      "username": "admin_zhang",
      "email": "zhang@company.com",
      "role": "address_approver"
    }
  },
  "message": "登录成功",
  "timestamp": 1703123456789
}
```

**失败响应 (401)**：

```json
{
  "success": false,
  "errorCode": 40102,
  "message": "用户名或密码错误",
  "timestamp": 1703123456789
}
```

## 4.2 管理员登出

### 接口信息

- **路径**: `POST /admin/logout`
- **说明**: 管理员登出，使当前Token失效
- **权限要求**: 需要有效的管理员Token

### 请求头

```http
X-ADMIN-TOKEN: your_admin_token_here
```

### 响应示例

**成功响应 (200)**：

```json
{
  "success": true,
  "message": "登出成功",
  "timestamp": 1703123456789
}
```

## 4.3 查询待签名的收款地址

### 接口信息

- **路径**: `GET /admin/collection-addresses/pending`
- **说明**: 查询所有需要管理端签名确认的收款地址配置
- **权限要求**: `address_approver` 或 `super_admin`

### 请求参数

| 参数名   | 类型    | 必填 | 说明                      |
| -------- | ------- | ---- | ------------------------- |
| page     | integer | -    | 页码，默认1               |
| pageSize | integer | -    | 每页数量，默认20，最大100 |
| chainId  | string  | -    | 按链ID过滤                |

### 请求示例

```http
GET /admin/collection-addresses/pending?page=1&pageSize=20&chainId=60
```

### 响应示例

```json
{
  "success": true,
  "data": {
    "pendingAddresses": [
      {
        "configId": "collection_config_789",
        "enterpriseId": "550e8400-e29b-41d4-a716-446655440000",
        "enterpriseName": "示例科技有限公司",
        "chainId": "60",
        "chainName": "Ethereum主网",
        "targetAddress": "0x9876543210987654321098765432109876543210",
        "submittedAt": "2024-12-20T10:00:00Z",
        "waitingDays": 1
      },
      {
        "configId": "collection_config_790",
        "enterpriseId": "660f9511-f3ac-52e5-b827-557766551111",
        "enterpriseName": "另一家企业",
        "chainId": "714",
        "chainName": "BSC主网",
        "targetAddress": "0xabcdefabcdefabcdefabcdefabcdefabcdefabcdef",
        "submittedAt": "2024-12-19T15:30:00Z",
        "waitingDays": 2
      }
    ],
    "pagination": {
      "page": 1,
      "pageSize": 20,
      "total": 5,
      "totalPages": 1
    }
  },
  "message": "查询成功",
  "timestamp": 1703123456789
}
```

## 4.4 设置收款地址签名

### 接口信息

- **路径**: `POST /admin/collection-addresses/{configId}/sign`
- **说明**: 管理端对收款地址进行区块链签名确认
- **权限要求**: `address_approver` 或 `super_admin`

### 路径参数

| 参数名   | 类型   | 必填 | 说明       |
| -------- | ------ | ---- | ---------- |
| configId | string | ✓   | 归集配置ID |

### 请求参数

| 参数名              | 类型    | 必填 | 说明                            |
| ------------------- | ------- | ---- | ------------------------------- |
| approved            | boolean | ✓   | 是否批准：true=批准，false=拒绝 |
| reason              | string  | -    | 审批原因                        |
| salt                | string  | ✓   | 随机盐值（仅approved=true时）   |
| blockchainSignature | string  | ✓   | 区块链签名（仅approved=true时） |

### 区块链签名机制

**签名数据格式**：

```
targetAddress + salt
```

**签名过程**：

1. 管理端生成随机salt
2. 将收款地址和salt拼接
3. 使用管理端区块链私钥对拼接后的数据进行签名
4. 将salt和签名存储到数据库
5. 归集配置状态变为active，开始执行自动归集

### 请求示例

**批准地址**：

```json
{
  "approved": true,
  "reason": "收款地址验证通过",
  "salt": "abc123def456ghi789jkl012mno345",
  "blockchainSignature": "0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef12"
}
```

**拒绝地址**：

```json
{
  "approved": false,
  "reason": "地址格式不正确或存在安全风险"
}
```

### 响应示例

**批准成功**：

```json
{
  "success": true,
  "data": {
    "configId": "collection_config_789",
    "enterpriseId": "550e8400-e29b-41d4-a716-446655440000",
    "status": "active",
    "targetAddress": "0x9876543210987654321098765432109876543210",
    "salt": "abc123def456ghi789jkl012mno345",
    "blockchainSignature": "0x1234567890abcdef...",
    "approvedAt": "2024-12-20T14:00:00Z",
    "approvedBy": "admin_001"
  },
  "message": "收款地址签名确认成功，自动归集配置已激活",
  "timestamp": 1703123456789
}
```

### 权限验证错误响应

**无Token (401)**：

```json
{
  "success": false,
  "errorCode": 40101,
  "message": "缺少管理员认证Token",
  "timestamp": 1703123456789
}
```

**Token无效 (401)**：

```json
{
  "success": false,
  "errorCode": 40102,
  "message": "管理员Token无效或已过期",
  "timestamp": 1703123456789
}
```

**权限不足 (403)**：

```json
{
  "success": false,
  "errorCode": 40301,
  "message": "权限不足，需要address_approver或super_admin权限",
  "timestamp": 1703123456789
}
```

## 4.5 查询企业审计日志

### 接口信息

- **路径**: `GET /admin/enterprises/{enterpriseId}/audit-logs`
- **说明**: 查询指定企业的配置变更审计日志
- **权限要求**: `super_admin` 或 `read_only_admin`

### 路径参数

| 参数名       | 类型   | 必填 | 说明   |
| ------------ | ------ | ---- | ------ |
| enterpriseId | string | 是   | 企业ID |

### 请求参数

| 参数名    | 类型   | 必填 | 说明                                     |
| --------- | ------ | ---- | ---------------------------------------- |
| page      | number | 否   | 页码，默认1                              |
| pageSize  | number | 否   | 每页数量，默认50，最大100                |
| action    | string | 否   | 操作类型过滤                             |
| resource  | string | 否   | 资源类型过滤                             |
| riskLevel | string | 否   | 风险等级过滤（low/medium/high/critical） |
| startDate | string | 否   | 开始时间（ISO格式）                      |
| endDate   | string | 否   | 结束时间（ISO格式）                      |

### 响应示例

**成功响应 (200)**：

```json
{
  "success": true,
  "data": {
    "logs": [
      {
        "id": "550e8400-e29b-41d4-a716-446655440000",
        "operatorType": "admin",
        "operatorId": "admin_001",
        "operatorName": "管理员张三",
        "action": "APPROVE_COLLECTION_ADDRESS",
        "resource": "collection_address",
        "resourceId": "config_123",
        "oldValues": null,
        "newValues": {
          "targetAddress": "0x1234567890abcdef1234567890abcdef12345678",
          "approved": true,
          "reason": "地址验证通过"
        },
        "changesSummary": "管理员批准收款地址 0x1234567890abcdef1234567890abcdef12345678, 原因: 地址验证通过",
        "riskLevel": "high",
        "ipAddress": "192.168.1.100",
        "userAgent": "Mozilla/5.0...",
        "success": true,
        "createdAt": "2024-12-20T14:30:00Z"
      }
    ],
    "total": 1,
    "page": 1,
    "pageSize": 50,
    "totalPages": 1
  },
  "message": "查询成功",
  "timestamp": 1703123456789
}
```

## 4.6 查询管理员操作日志

### 接口信息

- **路径**: `GET /admin/operation-logs`
- **说明**: 查询管理员操作日志
- **权限要求**: `super_admin`

### 请求参数

| 参数名    | 类型    | 必填 | 说明                      |
| --------- | ------- | ---- | ------------------------- |
| page      | number  | 否   | 页码，默认1               |
| pageSize  | number  | 否   | 每页数量，默认50，最大100 |
| adminId   | string  | 否   | 管理员ID过滤              |
| action    | string  | 否   | 操作类型过滤              |
| resource  | string  | 否   | 资源类型过滤              |
| success   | boolean | 否   | 操作结果过滤              |
| startDate | string  | 否   | 开始时间（ISO格式）       |
| endDate   | string  | 否   | 结束时间（ISO格式）       |

### 响应示例

**成功响应 (200)**：

```json
{
  "success": true,
  "data": {
    "logs": [
      {
        "id": "550e8400-e29b-41d4-a716-446655440001",
        "adminId": "admin_001",
        "action": "SIGN_COLLECTION_ADDRESS",
        "resource": "collection_address",
        "resourceId": "config_123",
        "details": {
          "targetAddress": "0x1234567890abcdef1234567890abcdef12345678",
          "approved": true,
          "salt": "abc123def456",
          "blockchainSignature": "0x1234567890abcdef..."
        },
        "ipAddress": "192.168.1.100",
        "userAgent": "Mozilla/5.0...",
        "success": true,
        "createdAt": "2024-12-20T14:30:00Z",
        "admin": {
          "username": "admin_zhang",
          "email": "zhang@company.com",
          "role": "address_approver"
        }
      }
    ],
    "total": 1,
    "page": 1,
    "pageSize": 50,
    "totalPages": 1
  },
  "message": "查询成功",
  "timestamp": 1703123456789
}
```

## 4.7 获取审计统计信息

### 接口信息

- **路径**: `GET /admin/audit-statistics`
- **说明**: 获取审计日志统计信息，包括操作数量、风险分布等
- **权限要求**: `super_admin` 或 `read_only_admin`

### 请求参数

| 参数名       | 类型   | 必填 | 说明                       |
| ------------ | ------ | ---- | -------------------------- |
| enterpriseId | string | 否   | 企业ID，不填则统计所有企业 |
| days         | number | 否   | 统计天数，默认30天         |

### 响应示例

**成功响应 (200)**：

```json
{
  "success": true,
  "data": {
    "period": "30 天",
    "totalOperations": 1250,
    "failedOperations": 15,
    "successRate": "98.80%",
    "riskLevelStats": [
      {
        "riskLevel": "critical",
        "count": 25
      },
      {
        "riskLevel": "high", 
        "count": 180
      },
      {
        "riskLevel": "medium",
        "count": 420
      },
      {
        "riskLevel": "low",
        "count": 625
      }
    ],
    "topActions": [
      {
        "action": "UPDATE_AUTO_COLLECTION_CONFIG",
        "count": 350
      },
      {
        "action": "UPDATE_ENTERPRISE_INFO",
        "count": 280
      },
      {
        "action": "APPROVE_COLLECTION_ADDRESS",
        "count": 150
      }
    ]
  },
  "message": "查询成功",
  "timestamp": 1703123456789
}
```

## 4.8 查询所有转账记录

### 接口信息

- **路径**: `GET /admin/transfer-records`
- **说明**: SaaS管理员查询所有企业的转账记录，用于系统监控和审计
- **权限要求**: `super_admin` 或 `read_only_admin`

### 请求参数

| 参数名       | 类型    | 必填 | 说明                                                    |
| ------------ | ------- | ---- | ------------------------------------------------------- |
| enterpriseId | string  | -    | 企业ID筛选                                              |
| enterpriseName | string | -    | 企业名称筛选（模糊匹配）                               |
| uid          | string  | -    | 用户ID筛选                                              |
| orderNo      | string  | -    | 订单号筛选                                              |
| tokenId      | string  | -    | 通证类型筛选：0x01(USDT)、0x02(USDC)、0x03(WETH)等     |
| chainId      | string  | -    | 链ID筛选：60(Ethereum)、714(BSC)、195(TRON)等          |
| status       | string  | -    | 状态筛选：pending/signature_verified/executing/completed/failed/cancelled |
| transferType | string  | -    | 转账类型筛选：collection/manual/batch                   |
| riskLevel    | string  | -    | 风险等级筛选：low/medium/high/critical                  |
| startTime    | string  | -    | 开始时间（ISO 8601格式）                                |
| endTime      | string  | -    | 结束时间（ISO 8601格式）                                |
| minAmount    | string  | -    | 最小金额筛选（18位小数精度）                            |
| maxAmount    | string  | -    | 最大金额筛选（18位小数精度）                            |
| sortBy       | string  | -    | 排序字段：createdAt/amount/completedAt，默认createdAt   |
| sortOrder    | string  | -    | 排序方向：asc/desc，默认desc                            |
| page         | integer | -    | 页码，默认1                                             |
| pageSize     | integer | -    | 每页数量，默认20，最大100                               |

### 请求示例

**查询所有失败的转账记录**：

```http
GET /admin/transfer-records?status=failed&sortBy=createdAt&sortOrder=desc
X-ADMIN-TOKEN: your_admin_token_here
X-ADMIN-ROLE: super_admin
```

**查询特定企业的大额转账**：

```http
GET /admin/transfer-records?enterpriseId=550e8400-e29b-41d4-a716-446655440000&minAmount=50000000000000000000000&riskLevel=high
X-ADMIN-TOKEN: your_admin_token_here
X-ADMIN-ROLE: super_admin
```

**查询最近24小时的所有转账**：

```http
GET /admin/transfer-records?startTime=2024-12-19T10:00:00Z&endTime=2024-12-20T10:00:00Z&page=1&pageSize=50
X-ADMIN-TOKEN: your_admin_token_here
X-ADMIN-ROLE: read_only_admin
```

### 响应示例

**成功响应 (200)**：

```json
{
  "success": true,
  "data": {
    "records": [
      {
        "transferId": "transfer_123456789",
        "orderNo": "TXN_20241220_001",
        "enterpriseId": "550e8400-e29b-41d4-a716-446655440000",
        "enterpriseName": "示例科技有限公司",
        "enterpriseContactEmail": "admin@example.com",
        "uid": "user12345",
        "transferType": "collection",
        "tokenId": "0x01",
        "tokenSymbol": "USDT",
        "chainId": "60",
        "chainName": "Ethereum主网",
        "fromAddress": "0x1234567890123456789012345678901234567890",
        "toAddress": "0x9876543210987654321098765432109876543210",
        "requestAmount": "100000000000000000000000",
        "actualAmount": "99985000000000000000000",
        "feeAmount": "15000000000000000000",
        "zkpayDepositId": "zkpay_dep_456789",
        "zkpayCheckId": "zkpay_check_789012",
        "status": "completed",
        "statusText": "已完成",
        "riskLevel": "high",
        "riskReason": "大额转账：超过10万USDT",
        "createdAt": "2024-12-20T10:00:00Z",
        "signatureVerifiedAt": "2024-12-20T10:01:00Z",
        "executedAt": "2024-12-20T10:05:00Z",
        "completedAt": "2024-12-20T10:15:00Z",
        "txHash": "0xabc123def456ghi789jkl012mno345pqr678stu901vwx234yzab567cdef890",
        "blockNumber": 18500000,
        "confirmations": 12,
        "webhookSent": true,
        "webhookRetryCount": 0,
        "errorMessage": null,
        "remark": "自动归集转账",
        "operatorInfo": {
          "operatorType": "system",
          "operatorId": "auto_collection_service",
          "ipAddress": "10.0.1.100"
        }
      },
      {
        "transferId": "transfer_987654321",
        "orderNo": "TXN_20241220_002",
        "enterpriseId": "660f9511-f3ac-52e5-b827-557766551111",
        "enterpriseName": "另一家企业",
        "enterpriseContactEmail": "contact@another.com",
        "uid": "user67890",
        "transferType": "manual",
        "tokenId": "0x02",
        "tokenSymbol": "USDC",
        "chainId": "714",
        "chainName": "BSC主网",
        "fromAddress": "0xabcdefabcdefabcdefabcdefabcdefabcdefabcdef",
        "toAddress": "0xfedcbafedcbafedcbafedcbafedcbafedcbafedcba",
        "requestAmount": "5000000000000000000000",
        "actualAmount": "0",
        "feeAmount": "0",
        "zkpayDepositId": null,
        "zkpayCheckId": null,
        "status": "failed",
        "statusText": "失败",
        "riskLevel": "medium",
        "riskReason": "手动转账失败",
        "createdAt": "2024-12-20T11:00:00Z",
        "signatureVerifiedAt": "2024-12-20T11:01:00Z",
        "executedAt": "2024-12-20T11:05:00Z",
        "completedAt": null,
        "txHash": null,
        "blockNumber": null,
        "confirmations": 0,
        "webhookSent": true,
        "webhookRetryCount": 3,
        "errorMessage": "ZKPay服务暂时不可用，请稍后重试",
        "remark": "手动转账失败，需要人工处理",
        "operatorInfo": {
          "operatorType": "admin",
          "operatorId": "admin_001",
          "ipAddress": "192.168.1.100"
        }
      }
    ],
    "pagination": {
      "page": 1,
      "pageSize": 20,
      "total": 2856,
      "totalPages": 143
    },
    "statistics": {
      "totalAmount": "15600000000000000000000000",
      "totalFee": "234000000000000000000",
      "successCount": 2654,
      "failedCount": 202,
      "successRate": "92.93%",
      "avgCompletionTime": "12.3分钟",
      "riskLevelDistribution": {
        "low": 1200,
        "medium": 980,
        "high": 520,
        "critical": 156
      },
      "enterpriseDistribution": {
        "totalEnterprises": 45,
        "activeEnterprises": 42,
        "topEnterprises": [
          {
            "enterpriseId": "550e8400-e29b-41d4-a716-446655440000",
            "enterpriseName": "示例科技有限公司",
            "transferCount": 456,
            "totalAmount": "2800000000000000000000000"
          }
        ]
      }
    }
  },
  "message": "查询成功",
  "timestamp": 1703123456789
}
```

### 响应字段说明

除了包含3.8接口的所有字段外，管理员接口还包含以下额外字段：

| 字段名                                    | 类型   | 说明                           |
| ----------------------------------------- | ------ | ------------------------------ |
| data.records[].enterpriseContactEmail     | string | 企业联系邮箱                   |
| data.records[].riskLevel                  | string | 风险等级：low/medium/high/critical |
| data.records[].riskReason                 | string | 风险评估原因                   |
| data.records[].operatorInfo               | object | 操作者信息                     |
| data.records[].operatorInfo.operatorType | string | 操作者类型：system/admin/api   |
| data.records[].operatorInfo.operatorId   | string | 操作者ID                       |
| data.records[].operatorInfo.ipAddress    | string | 操作IP地址                     |
| data.statistics.riskLevelDistribution    | object | 风险等级分布统计               |
| data.statistics.enterpriseDistribution   | object | 企业分布统计                   |

### 风险等级评估规则

| 风险等级 | 评估条件                                        | 示例                           |
| -------- | ----------------------------------------------- | ------------------------------ |
| low      | 小额自动归集转账（< 1000 USDT）                 | 日常用户钱包资产归集           |
| medium   | 中等金额转账（1000-10000 USDT）或手动转账       | 企业手动转账操作               |
| high     | 大额转账（10000-100000 USDT）                   | 大额资产归集                   |
| critical | 超大额转账（> 100000 USDT）或异常行为           | 巨额转账、频繁失败、可疑模式   |

### 使用场景

**系统监控**：
- 实时监控所有企业的转账活动
- 识别异常转账模式和可疑行为
- 监控系统整体性能和稳定性

**风险管控**：
- 审查高风险和超大额转账
- 分析转账失败原因和趋势
- 识别需要人工干预的异常情况

**业务分析**：
- 统计各企业的转账活跃度
- 分析不同链和通证的使用情况
- 生成系统运营报告

**合规审计**：
- 提供完整的转账审计轨迹
- 支持监管合规检查
- 记录所有操作者信息

### 性能和安全注意事项

- **权限控制**: 严格验证管理员权限，只有super_admin和read_only_admin可访问
- **数据脱敏**: 敏感信息（如完整地址）在必要时进行部分脱敏显示
- **查询限制**: 大数据量查询时自动应用合理的时间范围和分页限制
- **审计日志**: 所有管理员查询操作都会被记录到审计日志中
- **缓存策略**: 统计数据使用缓存机制，减少数据库压力

## 审计日志操作类型说明

### 企业审计日志操作类型

| 操作类型                      | 资源类型               | 风险等级        | 说明               |
| ----------------------------- | ---------------------- | --------------- | ------------------ |
| UPDATE_AUTO_COLLECTION_CONFIG | auto_collection_config | high/critical   | 自动归集配置变更   |
| APPROVE_COLLECTION_ADDRESS    | collection_address     | high            | 管理员批准收款地址 |
| REJECT_COLLECTION_ADDRESS     | collection_address     | high            | 管理员拒绝收款地址 |
| UPDATE_ENTERPRISE_INFO        | enterprise             | medium/critical | 企业信息变更       |
| UPDATE_CREDENTIALS            | enterprise_credentials | critical        | 密钥重新生成       |
| UPDATE_WITHDRAWAL_CONFIG      | withdrawal_config      | high            | 提现配置变更       |
| CREATE_ENTERPRISE             | enterprise             | medium          | 企业注册           |
| UPDATE_WEBHOOK_CONFIG         | webhook_config         | medium          | Webhook配置变更    |

### 管理员操作日志操作类型

| 操作类型                | 资源类型           | 说明             |
| ----------------------- | ------------------ | ---------------- |
| LOGIN                   | admin_session      | 管理员登录       |
| LOGOUT                  | admin_session      | 管理员登出       |
| SIGN_COLLECTION_ADDRESS | collection_address | 收款地址签名操作 |
| VIEW_ENTERPRISE_INFO    | enterprise         | 查看企业信息     |
| VIEW_AUDIT_LOGS         | audit_logs         | 查看审计日志     |
| CREATE_ADMIN_USER       | admin_user         | 创建管理员用户   |
| UPDATE_ADMIN_USER       | admin_user         | 更新管理员信息   |
| DISABLE_ADMIN_USER      | admin_user         | 禁用管理员用户   |

### 风险等级说明

| 风险等级 | 说明                           | 示例操作                       |
| -------- | ------------------------------ | ------------------------------ |
| low      | 低风险操作，对系统安全影响较小 | 更新Webhook URL、查看信息      |
| medium   | 中等风险操作，需要关注         | 更新企业描述、联系方式         |
| high     | 高风险操作，涉及资金安全       | 收款地址变更、提现配置         |
| critical | 极高风险操作，需要严格审计     | 密钥重新生成、企业核心信息变更 |

## 自动转账验证机制

当系统执行自动归集到收款池地址时，会进行以下验证：

1. **查询地址签名**：从数据库查询目标地址的salt和区块链签名
2. **重新计算签名**：使用 `targetAddress + salt` 重新计算签名
3. **签名验证**：对比计算出的签名与数据库中存储的签名
4. **执行转账**：只有签名验证通过的地址才会执行自动归集
5. **记录日志**：记录验证结果和转账执行情况

**验证伪代码**：

```javascript
// 从数据库获取归集配置和地址签名
const config = await getCollectionConfig(configId);
if (!config || config.status !== 'active') {
  throw new Error('归集配置未激活');
}

// 重新计算签名
const signData = config.targetAddress + config.salt;
const calculatedSignature = await blockchainSign(signData);

// 验证签名
if (calculatedSignature !== config.blockchainSignature) {
  throw new Error('收款地址签名验证失败');
}

// 执行自动归集
await executeCollection(config.targetAddress, amount);
```

---

*文档最后更新时间：2025年1月*
