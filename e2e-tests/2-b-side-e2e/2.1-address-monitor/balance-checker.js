/**
 * 余额检查器
 * 定期检查监听地址的余额变化
 */
const colors = require('colors');
const { BlockchainUtils } = require('../../utils/blockchain-utils');
const { TestHelpers } = require('../../utils/test-helpers');
const { getTestConfig } = require('../../config/test-config');

class BalanceChecker {
  constructor() {
    this.config = getTestConfig();
    this.blockchain = new BlockchainUtils(this.config.blockchain);
    this.monitoredAddresses = new Map();
    this.balanceHistory = new Map();
    this.isRunning = false;
    this.checkInterval = null;
  }

  /**
   * 添加监听地址
   */
  addAddress(address, label, tokenAddress = null) {
    this.monitoredAddresses.set(address, {
      label,
      tokenAddress,
      addedAt: new Date(),
      lastBalance: '0',
      balanceChanges: 0
    });
    
    console.log(colors.green(`📍 添加余额监听: ${label} (${address.substring(0, 10)}...)`));
  }

  /**
   * 移除监听地址
   */
  removeAddress(address) {
    if (this.monitoredAddresses.delete(address)) {
      console.log(colors.yellow(`🗑️  移除监听地址: ${address.substring(0, 10)}...`));
      return true;
    }
    return false;
  }

  /**
   * 开始余额监控
   */
  async startMonitoring(intervalMs = 10000) {
    if (this.isRunning) {
      console.log(colors.yellow('⚠️  余额监控已在运行中'));
      return;
    }

    console.log(colors.cyan(`👀 开始余额监控 (间隔: ${intervalMs}ms)...\n`));
    
    this.isRunning = true;
    
    // 初始余额检查
    await this.checkAllBalances();
    
    // 定期检查
    this.checkInterval = setInterval(async () => {
      if (this.isRunning) {
        await this.checkAllBalances();
      }
    }, intervalMs);

    console.log(colors.green(`✅ 余额监控已启动，监听 ${this.monitoredAddresses.size} 个地址\n`));
  }

  /**
   * 停止余额监控
   */
  stopMonitoring() {
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
    }
    
    this.isRunning = false;
    console.log(colors.yellow('⏹️  余额监控已停止'));
    
    // 显示最终统计
    this.printFinalStats();
  }

  /**
   * 检查所有地址余额
   */
  async checkAllBalances() {
    const checkTime = new Date();
    console.log(colors.gray(`🔍 余额检查: ${checkTime.toLocaleTimeString()}`));

    for (const [address, info] of this.monitoredAddresses) {
      try {
        const balance = await this.blockchain.getBalance(address, info.tokenAddress);
        await this.processBalanceChange(address, info, balance, checkTime);
        
      } catch (error) {
        console.log(colors.red(`❌ 检查余额失败 ${info.label}: ${error.message}`));
      }
    }
    
    console.log(); // 空行分隔
  }

  /**
   * 处理余额变化
   */
  async processBalanceChange(address, info, currentBalance, checkTime) {
    const currentBalanceWei = BigInt(currentBalance.balance);
    const lastBalanceWei = BigInt(info.lastBalance);
    
    // 检查是否有变化
    if (currentBalanceWei !== lastBalanceWei) {
      const change = currentBalanceWei - lastBalanceWei;
      const changeFormatted = this.formatBalanceChange(change, currentBalance.symbol);
      
      info.balanceChanges++;
      info.lastBalance = currentBalance.balance;
      
      // 记录余额历史
      if (!this.balanceHistory.has(address)) {
        this.balanceHistory.set(address, []);
      }
      
      this.balanceHistory.get(address).push({
        timestamp: checkTime,
        balance: currentBalance.balance,
        change: change.toString(),
        formatted: currentBalance.formatted
      });

      // 显示变化
      if (change > 0n) {
        console.log(colors.green(`💰 ${info.label}: +${changeFormatted} (余额: ${currentBalance.formatted} ${currentBalance.symbol})`));
        
        // 检查是否触发归集条件
        await this.checkCollectionTrigger(address, info, currentBalance);
      } else {
        console.log(colors.blue(`💸 ${info.label}: ${changeFormatted} (余额: ${currentBalance.formatted} ${currentBalance.symbol})`));
      }
      
    } else {
      // 无变化时显示当前余额（较少频率）
      if (parseFloat(currentBalance.formatted) > 0) {
        console.log(colors.gray(`   ${info.label}: ${currentBalance.formatted} ${currentBalance.symbol}`));
      }
    }
  }

  /**
   * 格式化余额变化
   */
  formatBalanceChange(change, symbol) {
    const changeEther = parseFloat(change.toString()) / Math.pow(10, 18);
    return `${changeEther.toFixed(6)} ${symbol}`;
  }

  /**
   * 检查归集触发条件
   */
  async checkCollectionTrigger(address, info, balance) {
    try {
      const balanceAmount = parseFloat(balance.formatted);
      const threshold = 0.1; // 0.1 BNB 触发归集
      
      if (balanceAmount >= threshold) {
        console.log(colors.yellow(`🔔 触发归集条件: ${info.label}`));
        console.log(`   当前余额: ${balance.formatted} ${balance.symbol}`);
        console.log(`   归集阈值: ${threshold} ${balance.symbol}`);
        console.log(`   建议执行归集操作\n`);
        
        // 这里可以自动触发归集模拟器
        // await this.triggerAutoCollection(address, balance);
      }
      
    } catch (error) {
      console.log(colors.red(`❌ 检查归集条件失败: ${error.message}`));
    }
  }

  /**
   * 获取地址余额历史
   */
  getBalanceHistory(address) {
    return this.balanceHistory.get(address) || [];
  }

  /**
   * 获取所有地址的当前余额
   */
  async getCurrentBalances() {
    const balances = {};
    
    for (const [address, info] of this.monitoredAddresses) {
      try {
        const balance = await this.blockchain.getBalance(address, info.tokenAddress);
        balances[address] = {
          label: info.label,
          balance: balance.formatted,
          symbol: balance.symbol,
          wei: balance.balance
        };
      } catch (error) {
        balances[address] = {
          label: info.label,
          error: error.message
        };
      }
    }
    
    return balances;
  }

  /**
   * 打印余额报告
   */
  async printBalanceReport() {
    console.log(colors.cyan('\n📊 余额监控报告:'));
    
    const balances = await this.getCurrentBalances();
    
    for (const [address, data] of Object.entries(balances)) {
      if (data.error) {
        console.log(colors.red(`❌ ${data.label}: 查询失败`));
      } else {
        console.log(colors.blue(`💰 ${data.label}: ${data.balance} ${data.symbol}`));
      }
    }
    
    console.log();
  }

  /**
   * 打印最终统计
   */
  printFinalStats() {
    console.log(colors.cyan('\n📈 余额监控统计:'));
    console.log(`   监听地址数: ${this.monitoredAddresses.size}`);
    
    let totalChanges = 0;
    for (const [address, info] of this.monitoredAddresses) {
      totalChanges += info.balanceChanges;
      console.log(`   ${info.label}: ${info.balanceChanges} 次变化`);
    }
    
    console.log(`   总变化次数: ${totalChanges}`);
    console.log(`   历史记录数: ${Array.from(this.balanceHistory.values()).reduce((sum, history) => sum + history.length, 0)}`);
    console.log();
  }

  /**
   * 导出余额历史数据
   */
  exportBalanceHistory(filePath) {
    const historyData = {
      exportTime: new Date().toISOString(),
      network: this.config.blockchain.network,
      chainId: this.config.blockchain.chainId,
      addresses: {}
    };

    for (const [address, history] of this.balanceHistory) {
      const info = this.monitoredAddresses.get(address);
      historyData.addresses[address] = {
        label: info?.label || 'unknown',
        history: history
      };
    }

    fs.writeFileSync(filePath, JSON.stringify(historyData, null, 2));
    console.log(colors.green(`✅ 余额历史已导出: ${filePath}`));
    
    return filePath;
  }
}

// 命令行执行
if (require.main === module) {
  const checker = new BalanceChecker();

  async function runBalanceChecker() {
    try {
      // 添加一些测试地址
      checker.addAddress('0x1234567890123456789012345678901234567890', '测试地址1');
      checker.addAddress('0x9876543210987654321098765432109876543210', '测试地址2');
      checker.addAddress('0x742d35Cc6634C0532925a3b8D0000000000000000', '目标归集地址');

      // 如果有USDT地址，也监听USDT余额
      if (checker.config.blockchain.testTokens?.USDT) {
        checker.addAddress('0x1234567890123456789012345678901234567890', '测试地址1-USDT', checker.config.blockchain.testTokens.USDT);
      }

      // 开始监控
      await checker.startMonitoring(15000); // 15秒检查一次

      // 优雅退出
      process.on('SIGINT', () => {
        console.log(colors.yellow('\n📊 最终余额报告:'));
        checker.printBalanceReport().then(() => {
          
          // 导出历史数据
          const historyPath = path.join(__dirname, `balance-history-${Date.now()}.json`);
          checker.exportBalanceHistory(historyPath);
          
          checker.stopMonitoring();
          process.exit(0);
        });
      });

      console.log(colors.blue('按 Ctrl+C 停止余额监控'));

      // 定期打印报告
      setInterval(async () => {
        if (checker.isRunning) {
          await checker.printBalanceReport();
        }
      }, 60000); // 每分钟打印一次报告

    } catch (error) {
      console.log(colors.red(`❌ 余额检查器启动失败: ${error.message}`));
      process.exit(1);
    }
  }

  runBalanceChecker();
}

module.exports = { BalanceChecker };
