# B端用户端到端测试套件

本目录包含专门针对B端用户（企业用户）的完整端到端测试套件，涵盖从企业注册到完整业务流程的所有测试场景。

## 📁 目录结构

```
2-b-side-e2e/
├── 2.1-address-monitor/          # 地址监控工具
│   ├── balance-checker.js        # 余额检查器
│   ├── deposit-monitor.js        # 充值监听器
│   └── event-listener.js         # 区块链事件监听器
├── 2.2-collection-simulator/     # 归集模拟器
│   └── auto-collection.js        # 自动归集模拟器
├── 2.3-withdrawal-simulator/     # 提现模拟器
│   └── withdrawal-request.js     # 提现申请模拟器
├── 2.4-b-side-tools/            # B端专用工具
│   ├── api-client.js            # B端专用API客户端
│   ├── enterprise-register.js   # 企业注册工具
│   ├── full-workflow-test.js    # 完整工作流测试
│   └── test-report-*.json       # 测试报告文件
└── README.md                    # 本文档
```

## 🎯 测试覆盖范围

### 1. 企业管理测试
- ✅ 企业注册流程
- ✅ API密钥生成和管理
- ✅ 公钥上传和验证
- ✅ Webhook配置和测试
- ✅ 企业信息更新
- ✅ 凭证重新生成

### 2. 地址监控测试
- ✅ 充值地址生成
- ✅ 余额实时监控
- ✅ 充值事件监听
- ✅ 区块链事件捕获
- ✅ Webhook通知推送

### 3. 自动归集测试
- ✅ 归集策略配置
- ✅ 触发条件检查
- ✅ 批量归集执行
- ✅ 归集状态监控
- ✅ 归集完成通知

### 4. 提现业务测试
- ✅ 提现申请创建
- ✅ 批量提现处理
- ✅ 提现状态监控
- ✅ 提现执行模拟
- ✅ 压力测试

### 5. 完整业务流程测试
- ✅ 端到端工作流
- ✅ 并发性能测试
- ✅ 查询功能测试
- ✅ 错误处理测试

## 🚀 快速开始

### 前置条件

1. **环境配置**
   ```bash
   # 确保已安装依赖
   cd /Users/qizhongzhu/zk_saas/e2e-tests
   npm install
   ```

2. **配置文件**
   - 确保 `config/test-config.js` 已正确配置
   - 检查区块链网络连接
   - 验证API服务端点

3. **密钥文件**
   - `test-enterprise-private-key.pem` - 企业私钥
   - `test-enterprise-public-key.pem` - 企业公钥

### 运行测试

#### 1. 完整工作流测试
```bash
# 运行完整的B端用户工作流测试
cd 2.4-b-side-tools
node full-workflow-test.js

# 选择测试模式
node full-workflow-test.js 1    # 完整工作流测试
node full-workflow-test.js 2    # 并发性能测试
node full-workflow-test.js 3    # 两者都运行
```

#### 2. 企业注册测试
```bash
cd 2.4-b-side-tools
node enterprise-register.js single           # 注册单个企业
node enterprise-register.js batch 5          # 批量注册5个企业
node enterprise-register.js update          # 测试企业信息更新
node enterprise-register.js regenerate      # 测试凭证重新生成
```

#### 3. 地址监控测试
```bash
# 余额监控
cd 2.1-address-monitor
node balance-checker.js

# 充值监听
node deposit-monitor.js

# 事件监听
node event-listener.js
```

#### 4. 自动归集测试
```bash
cd 2.2-collection-simulator
node auto-collection.js
```

#### 5. 提现测试
```bash
cd 2.3-withdrawal-simulator
node withdrawal-request.js
```

## 📊 测试报告

### 报告格式
测试完成后会生成详细的JSON格式报告，包含：

```json
{
  "startTime": 1757006869010,
  "endTime": 1757006870380,
  "totalDuration": 1370,
  "steps": [
    {
      "step": "企业注册",
      "success": true,
      "timestamp": 1757006869012,
      "duration": 1,
      "data": {
        "type": "existing",
        "enterpriseId": "9ae7bd07-6832-4f92-8c66-df5e858aedd9"
      }
    }
  ],
  "summary": {
    "totalSteps": 15,
    "successSteps": 14,
    "failedSteps": 1,
    "successRate": "93.33%",
    "avgStepDuration": "91.33ms"
  }
}
```

### 关键指标
- **成功率**: 通常应达到 85% 以上
- **平均响应时间**: 单个API调用 < 2000ms
- **并发处理能力**: 支持至少5个并发用户
- **错误处理**: 所有异常都应被正确捕获和记录

## 🔧 工具详解

### 2.1 地址监控工具

#### balance-checker.js
- **功能**: 实时监控指定地址的余额变化
- **特性**: 
  - 支持多地址同时监控
  - 自动检测归集触发条件
  - 余额历史记录导出
  - 可配置检查间隔

#### deposit-monitor.js
- **功能**: 监听BSC网络上的充值事件
- **特性**:
  - 实时区块监听
  - 待处理交易检查
  - Webhook通知模拟
  - 自动归集触发

#### event-listener.js
- **功能**: 监听智能合约事件
- **特性**:
  - 多合约事件监听
  - 事件分类处理
  - 历史记录导出
  - 统计信息展示

### 2.2 归集模拟器

#### auto-collection.js
- **功能**: 模拟自动归集策略的执行
- **特性**:
  - 策略配置管理
  - 触发条件评估
  - 批量归集执行
  - 进度可视化
  - Webhook通知

### 2.3 提现模拟器

#### withdrawal-request.js
- **功能**: 模拟B端用户的提现流程
- **特性**:
  - 单个/批量提现申请
  - 提现状态监控
  - 压力测试支持
  - 统计数据收集

### 2.4 B端专用工具

#### api-client.js
- **功能**: B端专用的API客户端
- **特性**:
  - 自动RSA签名
  - 批量操作支持
  - 完整业务流程
  - 错误处理

#### enterprise-register.js
- **功能**: 企业注册和管理工具
- **特性**:
  - 单个/批量企业注册
  - 企业信息更新
  - 凭证管理
  - 状态验证

#### full-workflow-test.js
- **功能**: 完整的端到端工作流测试
- **特性**:
  - 完整业务流程覆盖
  - 并发性能测试
  - 详细测试报告
  - 错误统计分析

## 🔍 测试场景

### 场景1: 新企业完整流程
1. 企业注册
2. 公钥上传
3. Webhook配置
4. 生成充值地址
5. 创建支付订单
6. 提现申请
7. 查询各类记录

### 场景2: 地址监控和归集
1. 添加监听地址
2. 模拟充值事件
3. 触发归集条件
4. 执行自动归集
5. 验证归集结果

### 场景3: 批量业务处理
1. 批量生成充值地址
2. 批量创建提现申请
3. 批量归集执行
4. 性能指标统计

### 场景4: 并发压力测试
1. 多用户并发操作
2. API响应时间测试
3. 系统稳定性验证
4. 错误率统计

## 📈 性能基准

### API响应时间基准
- 企业注册: < 3000ms
- 地址生成: < 1000ms
- 订单创建: < 2000ms
- 提现申请: < 1500ms
- 查询操作: < 500ms

### 并发处理基准
- 并发用户数: 5-10个
- 成功率: > 90%
- 平均响应时间: < 2000ms
- 系统稳定性: 无崩溃

### 监控指标基准
- 余额检查间隔: 10-15秒
- 事件监听延迟: < 30秒
- 归集触发延迟: < 60秒
- Webhook推送延迟: < 10秒

## 🐛 常见问题

### 1. 网络连接问题
```bash
# 检查网络连接
curl -X GET "http://localhost:3001/health"

# 检查区块链连接
node -e "console.log(require('./utils/blockchain-utils').checkConnection())"
```

### 2. 认证失败
- 检查API密钥是否正确
- 验证RSA私钥格式
- 确认企业状态为激活

### 3. 余额不足
- 确保测试地址有足够的BNB用于Gas费
- 检查代币余额是否满足测试需求

### 4. 合约调用失败
- 验证合约地址是否正确
- 检查合约是否已部署
- 确认网络ID匹配

## 📝 日志和调试

### 日志级别
- 🟢 **INFO**: 正常操作信息
- 🟡 **WARN**: 警告信息
- 🔴 **ERROR**: 错误信息
- 🔵 **DEBUG**: 调试信息

### 调试技巧
1. 使用 `colors` 库的彩色输出快速识别问题
2. 检查测试报告中的错误详情
3. 查看区块链浏览器确认交易状态
4. 使用Webhook测试工具验证通知

## 🔄 持续改进

### 测试覆盖率目标
- [ ] API接口覆盖率 > 95%
- [ ] 业务场景覆盖率 > 90%
- [ ] 错误场景覆盖率 > 80%
- [ ] 性能测试覆盖率 > 85%

### 未来增强计划
- [ ] 添加更多区块链网络支持
- [ ] 增强错误恢复机制
- [ ] 优化并发测试性能
- [ ] 添加可视化测试报告
- [ ] 集成CI/CD自动化测试

## 📞 支持

如有问题或建议，请：
1. 查看测试报告中的错误详情
2. 检查相关日志文件
3. 参考本文档的常见问题部分
4. 联系开发团队获取支持

---

**最后更新**: 2025年1月21日  
**版本**: v2.0.0  
**维护者**: ZK SaaS 开发团队

