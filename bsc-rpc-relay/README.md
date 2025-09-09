# BSC RPC中继节点

一个功能完整的BSC RPC中继节点，支持自定义地址响应和完整的RPC代理功能。

## 功能特性

### 🚀 核心功能
- **完整RPC代理**: 转发所有标准BSC RPC请求到上游节点
- **自定义响应**: 对特定地址查询返回预设的数据
- **负载均衡**: 支持多个上游RPC节点，自动故障转移
- **健康检查**: 实时监控上游节点健康状态
- **请求日志**: 详细的请求和响应日志记录

### 🛠 管理功能
- **动态配置**: 支持热更新自定义地址配置
- **管理API**: RESTful API管理自定义地址
- **状态监控**: 实时查看服务状态和统计信息
- **优雅关闭**: 支持优雅关闭和重启

## 快速开始

### 1. 安装依赖
```bash
cd bsc-rpc-relay
npm install
```

### 2. 配置环境
```bash
cp env.example .env
# 编辑 .env 文件配置你的设置
```

### 3. 启动服务
```bash
# 生产模式
./start.sh start

# 开发模式
./start.sh dev
```

### 4. 测试服务
```bash
./start.sh test
```

## 配置说明

### 环境变量配置 (.env)
```bash
# 服务端口
PORT=8545

# 上游BSC RPC节点列表（用逗号分隔）
UPSTREAM_RPC_URLS=https://bsc-dataseed1.binance.org,https://bsc-dataseed2.binance.org

# 日志级别
LOG_LEVEL=info

# 启用自定义地址响应
ENABLE_CUSTOM_RESPONSES=true

# 自定义地址配置文件路径
CUSTOM_ADDRESSES_CONFIG=./config/custom-addresses.json
```

### 自定义地址配置 (config/custom-addresses.json)
```json
{
  "customAddresses": {
    "0x1234567890123456789012345678901234567890": {
      "description": "测试地址",
      "balance": "0x1bc16d674ec80000",
      "nonce": "0x5",
      "code": "0x",
      "storage": {}
    }
  },
  "customTransactions": {
    "0x1111...": {
      "description": "自定义交易",
      "blockHash": "0x2222...",
      "from": "0x1234...",
      "to": "0xabcd...",
      "value": "0xde0b6b3a7640000"
    }
  },
  "customBlocks": {
    "0x1234567": {
      "description": "自定义区块",
      "number": "0x1234567",
      "hash": "0x2222...",
      "transactions": []
    }
  }
}
```

## API接口

### RPC端点
```
POST /
Content-Type: application/json

{
  "jsonrpc": "2.0",
  "method": "eth_getBalance",
  "params": ["0x1234567890123456789012345678901234567890", "latest"],
  "id": 1
}
```

### 管理接口

#### 健康检查
```
GET /health
```

#### 服务状态
```
GET /status
```

#### 添加自定义地址
```
POST /admin/custom-address
Content-Type: application/json

{
  "address": "0x1234567890123456789012345678901234567890",
  "data": {
    "description": "测试地址",
    "balance": "0x1bc16d674ec80000",
    "nonce": "0x5",
    "code": "0x"
  }
}
```

#### 删除自定义地址
```
DELETE /admin/custom-address/0x1234567890123456789012345678901234567890
```

#### 获取自定义配置
```
GET /admin/custom-config
```

## 使用场景

### 1. 开发测试
为特定地址设置固定的余额、nonce等数据，方便前端开发和测试。

### 2. 模拟环境
创建模拟的区块链环境，返回预设的交易和区块数据。

### 3. 性能优化
缓存常用地址的查询结果，减少对上游节点的请求。

### 4. 故障转移
当主要RPC节点不可用时，自动切换到备用节点。

## 支持的RPC方法

### 自定义响应支持
- `eth_getBalance` - 获取地址余额
- `eth_getTransactionCount` - 获取地址nonce
- `eth_getCode` - 获取合约代码
- `eth_getStorageAt` - 获取合约存储
- `eth_getTransactionByHash` - 获取交易详情
- `eth_getBlockByNumber` - 获取区块信息
- `eth_getBlockByHash` - 获取区块信息

### 完整代理支持
所有其他BSC RPC方法都会被完整代理到上游节点。

## 命令行工具

### 启动脚本 (start.sh)
```bash
./start.sh start     # 启动服务
./start.sh dev       # 开发模式启动
./start.sh test      # 测试服务
./start.sh stop      # 停止服务
./start.sh restart   # 重启服务
./start.sh status    # 查看状态
./start.sh logs      # 查看日志
./start.sh help      # 显示帮助
```

## 日志文件
- `logs/combined.log` - 所有日志
- `logs/error.log` - 错误日志

## 监控和调试

### 健康检查
```bash
curl http://localhost:8545/health
```

### 服务状态
```bash
curl http://localhost:8545/status
```

### 测试RPC请求
```bash
curl -X POST http://localhost:8545 \
  -H "Content-Type: application/json" \
  -d '{
    "jsonrpc": "2.0",
    "method": "eth_blockNumber",
    "params": [],
    "id": 1
  }'
```

## 故障排除

### 常见问题

1. **端口被占用**
   ```bash
   ./start.sh stop
   ./start.sh start
   ```

2. **上游节点不可用**
   - 检查 `UPSTREAM_RPC_URLS` 配置
   - 查看健康检查状态

3. **自定义响应不生效**
   - 确认 `ENABLE_CUSTOM_RESPONSES=true`
   - 检查配置文件格式
   - 查看日志文件

### 调试模式
```bash
LOG_LEVEL=debug ./start.sh dev
```

## 性能优化

### 建议配置
- 使用多个上游RPC节点实现负载均衡
- 适当调整请求超时时间和重试次数
- 定期清理日志文件

### 监控指标
- 请求响应时间
- 上游节点健康状态
- 自定义响应命中率

## 安全注意事项

1. **管理接口**: 生产环境应限制管理接口访问
2. **日志敏感信息**: 避免在日志中记录敏感数据
3. **上游节点**: 使用可信的BSC RPC节点

## 许可证

MIT License

## 贡献

欢迎提交Issue和Pull Request！
