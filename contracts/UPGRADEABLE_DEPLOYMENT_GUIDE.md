# GlobalWalletFactory 可升级合约部署指南

## 📋 概述

GlobalWalletFactory 已升级为可升级合约，使用 OpenZeppelin 的 UUPS (Universal Upgradeable Proxy Standard) 模式。

### 🔧 主要改进
- ✅ **权限安全修复** - 添加钱包和企业合约注册表，防止恶意调用
- ✅ **删除随机地址功能** - 只保留确定性地址功能，专注跨链一致性
- ✅ **可升级架构** - 支持合约逻辑升级，保持状态和地址不变
- ✅ **企业合约管理** - 统一管理企业收集合约注册

## 🚀 快速部署

### 1. 环境准备
```bash
# 安装依赖
npm install

# 编译合约
npm run compile
```

### 2. 部署命令
```bash
# 本地测试网络部署
npm run deploy-upgradeable-local

# BSC主网部署
npm run deploy-upgradeable-bsc

# 通用部署（使用默认网络）
npm run deploy-upgradeable
```

### 3. 验证部署
```bash
# 验证合约功能
npm run verify-factory

# 验证特定网络
npm run verify-factory-bsc
```

## 🔄 合约升级

### 升级命令
```bash
# 本地网络升级
npm run upgrade-factory-local

# BSC主网升级
npm run upgrade-factory-bsc

# 通用升级
npm run upgrade-factory
```

## 📊 部署记录

### 🌟 BSC主网部署结果 (生产环境)

**部署时间**: 2025-09-06 18:32:06 UTC  
**网络**: BSC主网 (Chain ID: 56)

**合约地址**:
- 🔗 **代理合约**: `0x8714c6eE380439e3bb50fc8804E4421Cbfa23e85`
- 📦 **实现合约**: `0xbBE4fc36088bB90A8649acf94c09646E803B0D94`
- 👤 **部署账户**: `0x9F537216EE9AC756DfD4b117B74870C8AcAaFE63`
- 🔧 **钱包实现**: `0x9bbB4e48124A8ae55d87A66B7f4359E35d0Ba89f`

**初始状态**:
- 📋 **合约版本**: `2.0.0`
- 👤 **主操作员**: `0x9F537216EE9AC756DfD4b117B74870C8AcAaFE63`
- 👑 **合约所有者**: `0x9F537216EE9AC756DfD4b117B74870C8AcAaFE63`
- 📊 **钱包总数**: `0`

**部署成功验证**: ✅
- ✅ 合约代码部署成功
- ✅ 初始化参数正确
- ✅ 权限设置正确
- ✅ 版本信息正确
- ✅ 所有函数接口完整
- ✅ 事件定义正确
- ✅ 可升级架构正常

**BSC浏览器链接**:
- 代理合约: https://bscscan.com/address/0x8714c6eE380439e3bb50fc8804E4421Cbfa23e85
- 实现合约: https://bscscan.com/address/0xbBE4fc36088bB90A8649acf94c09646E803B0D94

---

### 测试部署结果 (Hardhat Network)

**部署时间**: 2025-01-21 18:25:00 UTC

**合约地址**:
- 代理合约: `0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512`
- 实现合约: `0x5FbDB2315678afecb367f032d93F642f64180aa3`
- 部署账户: `0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266`

**初始状态**:
- 合约版本: `2.0.0`
- 主操作员: `0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266`
- 合约所有者: `0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266`
- 钱包总数: `0`

**部署成功验证**: ✅
- 合约代码部署成功
- 初始化参数正确
- 权限设置正确
- 版本信息正确

## 🔐 安全特性

### 权限控制
1. **主操作员权限** - 只有主操作员可以创建钱包和注册企业合约
2. **所有者权限** - 只有所有者可以升级合约和设置主操作员
3. **钱包注册表** - 只有已注册的钱包可以调用记录函数
4. **企业合约注册表** - 只有已注册的企业合约可以调用相关记录函数

### 升级安全
- 使用 UUPS 模式，升级逻辑在实现合约中
- 只有合约所有者可以执行升级
- 升级过程保持所有状态数据
- 代理合约地址永不改变

## 📝 使用示例

### 部署新合约
```javascript
// 使用脚本部署
const deployResult = await require('./scripts/deploy-upgradeable-factory.js')();
console.log('代理合约地址:', deployResult.proxyAddress);
```

### 升级现有合约
```javascript
// 使用脚本升级
const upgradeResult = await require('./scripts/upgrade-factory.js')();
console.log('升级成功，新版本:', upgradeResult.newVersion);
```

### 验证合约状态
```javascript
// 使用脚本验证
const isValid = await require('./scripts/verify-factory.js')();
console.log('验证结果:', isValid ? '通过' : '失败');
```

## 🛠️ 主要脚本说明

### 部署脚本 (`deploy-upgradeable-factory.js`)
- 部署可升级的 GlobalWalletFactory 合约
- 自动初始化合约参数
- 保存部署信息到 JSON 文件
- 验证部署结果

### 升级脚本 (`upgrade-factory.js`)
- 升级现有合约到新版本
- 验证升级权限
- 保持所有状态数据
- 记录升级历史

### 验证脚本 (`verify-factory.js`)
- 验证合约基本功能
- 检查权限设置
- 测试接口完整性
- 验证事件定义

## 📁 文件结构

```
contracts/
├── contracts/
│   └── GlobalWalletFactory.sol          # 主合约文件
├── scripts/
│   ├── deploy-upgradeable-factory.js    # 部署脚本
│   ├── upgrade-factory.js               # 升级脚本
│   └── verify-factory.js                # 验证脚本
├── deployments/                         # 部署记录目录
│   ├── latest-{network}.json            # 最新部署信息
│   ├── deployment-{network}-{timestamp}.json  # 部署历史
│   └── upgrade-{network}-{timestamp}.json     # 升级历史
└── UPGRADEABLE_DEPLOYMENT_GUIDE.md      # 本文档
```

## ⚠️ 注意事项

1. **网络选择**: 确保在正确的网络上部署和升级
2. **私钥安全**: 生产环境使用安全的私钥管理方案
3. **权限管理**: 部署后及时设置正确的主操作员地址
4. **备份重要**: 升级前备份重要的合约状态数据
5. **测试充分**: 在测试网络充分测试后再部署到主网

## 🔗 相关链接

- [OpenZeppelin Upgrades](https://docs.openzeppelin.com/upgrades-plugins/1.x/)
- [UUPS Proxy Pattern](https://eips.ethereum.org/EIPS/eip-1822)
- [Hardhat Upgrades Plugin](https://github.com/OpenZeppelin/openzeppelin-upgrades)

---

**最后更新**: 2025-01-21  
**版本**: 2.0.0  
**状态**: ✅ 已测试
