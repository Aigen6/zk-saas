/**
 * 测试助手工具
 * 提供通用的测试工具函数
 */
const colors = require('colors');
const fs = require('fs');
const path = require('path');

class TestHelpers {
  /**
   * 等待指定时间
   */
  static async sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * 重试执行函数
   */
  static async retry(fn, maxRetries = 3, delay = 1000) {
    for (let i = 0; i < maxRetries; i++) {
      try {
        return await fn();
      } catch (error) {
        if (i === maxRetries - 1) throw error;
        
        console.log(colors.yellow(`⚠️  重试 ${i + 1}/${maxRetries}: ${error.message}`));
        await this.sleep(delay);
      }
    }
  }

  /**
   * 格式化时间戳
   */
  static formatTimestamp(timestamp = Date.now()) {
    return new Date(timestamp).toISOString().replace(/[:.]/g, '-').slice(0, 19);
  }

  /**
   * 生成测试数据
   */
  static generateTestData(type) {
    const timestamp = Date.now();
    
    switch (type) {
      case 'enterprise':
        return {
          name: `测试企业_${timestamp}`,
          contactEmail: `test${timestamp}@enterprise.com`,
          contactPhone: `+86-138-${timestamp.toString().slice(-8)}`,
          businessLicense: `LICENSE-${timestamp}`,
          description: `自动生成的测试企业 ${timestamp}`,
          supportedChains: ['714'], // BSC
          webhookUrl: `https://webhook.site/test-${timestamp}`,
          businessType: 'testing'
        };

      case 'user':
        return {
          uid: `test_user_${timestamp}`,
          email: `user${timestamp}@test.com`,
          phone: `+86-139-${timestamp.toString().slice(-8)}`
        };

      case 'order':
        return {
          orderId: `order_${timestamp}`,
          productName: `测试商品_${timestamp}`,
          quantity: Math.floor(Math.random() * 5) + 1,
          price: (Math.random() * 100 + 10).toFixed(2)
        };

      case 'withdrawal':
        return {
          targetAddress: '0x742d35Cc6634C0532925a3b8D0000000000000000',
          amount: (Math.random() * 0.1 + 0.01).toFixed(6), // 0.01-0.11
          tokenId: '0x01',
          chainId: '714'
        };

      default:
        throw new Error(`未知的测试数据类型: ${type}`);
    }
  }

  /**
   * 验证API响应格式
   */
  static validateApiResponse(response, expectedFields = []) {
    if (!response || typeof response !== 'object') {
      throw new Error('无效的API响应格式');
    }

    if (!response.hasOwnProperty('success')) {
      throw new Error('API响应缺少success字段');
    }

    if (!response.hasOwnProperty('data') && response.success) {
      throw new Error('成功响应缺少data字段');
    }

    if (!response.hasOwnProperty('message')) {
      throw new Error('API响应缺少message字段');
    }

    // 验证必需字段
    if (expectedFields.length > 0 && response.success) {
      for (const field of expectedFields) {
        if (!response.data.hasOwnProperty(field)) {
          throw new Error(`响应数据缺少必需字段: ${field}`);
        }
      }
    }

    return true;
  }

  /**
   * 创建测试报告
   */
  static createTestReport(testName, results) {
    const report = {
      testName,
      timestamp: new Date().toISOString(),
      results,
      summary: {
        total: results.length,
        passed: results.filter(r => r.success).length,
        failed: results.filter(r => !r.success).length
      }
    };

    report.summary.passRate = (report.summary.passed / report.summary.total * 100).toFixed(2);

    return report;
  }

  /**
   * 保存测试报告到文件
   */
  static saveTestReport(report, directory = '.') {
    const filename = `${report.testName}-${this.formatTimestamp()}.json`;
    const filepath = path.join(directory, filename);
    
    fs.writeFileSync(filepath, JSON.stringify(report, null, 2));
    console.log(colors.green(`✅ 测试报告已保存: ${filepath}`));
    
    return filepath;
  }

  /**
   * 并行执行测试
   */
  static async runParallelTests(testFunctions, maxConcurrency = 5) {
    const results = [];
    
    for (let i = 0; i < testFunctions.length; i += maxConcurrency) {
      const batch = testFunctions.slice(i, i + maxConcurrency);
      
      console.log(colors.blue(`🔄 执行测试批次 ${Math.floor(i / maxConcurrency) + 1}: ${batch.length} 个测试`));
      
      const batchResults = await Promise.allSettled(
        batch.map(async (testFn, index) => {
          try {
            const result = await testFn();
            return { success: true, data: result, index: i + index };
          } catch (error) {
            return { success: false, error: error.message, index: i + index };
          }
        })
      );

      results.push(...batchResults.map(r => r.value));
      
      // 批次间延迟
      if (i + maxConcurrency < testFunctions.length) {
        await this.sleep(1000);
      }
    }

    return results;
  }

  /**
   * 验证地址格式
   */
  static validateAddress(address, type = 'ethereum') {
    switch (type) {
      case 'ethereum':
      case 'bsc':
        return /^0x[a-fA-F0-9]{40}$/.test(address);
      case 'tron':
        return /^T[a-zA-Z0-9]{33}$/.test(address);
      default:
        throw new Error(`不支持的地址类型: ${type}`);
    }
  }

  /**
   * 验证交易哈希格式
   */
  static validateTxHash(txHash, type = 'ethereum') {
    switch (type) {
      case 'ethereum':
      case 'bsc':
        return /^0x[a-fA-F0-9]{64}$/.test(txHash);
      case 'tron':
        return /^[a-fA-F0-9]{64}$/.test(txHash);
      default:
        throw new Error(`不支持的交易哈希类型: ${type}`);
    }
  }

  /**
   * 格式化金额
   */
  static formatAmount(amount, decimals = 18, symbol = '') {
    const formatted = (parseFloat(amount) / Math.pow(10, decimals)).toFixed(6);
    return symbol ? `${formatted} ${symbol}` : formatted;
  }

  /**
   * 解析金额为Wei
   */
  static parseAmountToWei(amount, decimals = 18) {
    return (BigInt(Math.floor(parseFloat(amount) * Math.pow(10, decimals)))).toString();
  }

  /**
   * 生成随机测试地址
   */
  static generateRandomAddress(type = 'ethereum') {
    switch (type) {
      case 'ethereum':
      case 'bsc':
        return '0x' + crypto.randomBytes(20).toString('hex');
      case 'tron':
        // 简化的Tron地址生成
        return 'T' + crypto.randomBytes(21).toString('base64').replace(/[^a-zA-Z0-9]/g, '').substring(0, 33);
      default:
        throw new Error(`不支持的地址类型: ${type}`);
    }
  }

  /**
   * 计算文件哈希
   */
  static calculateFileHash(filePath, algorithm = 'sha256') {
    const fileBuffer = fs.readFileSync(filePath);
    const hash = crypto.createHash(algorithm);
    hash.update(fileBuffer);
    return hash.digest('hex');
  }

  /**
   * 验证JSON Schema
   */
  static validateJsonSchema(data, schema) {
    // 简化的Schema验证
    for (const [key, type] of Object.entries(schema)) {
      if (!(key in data)) {
        throw new Error(`缺少必需字段: ${key}`);
      }
      
      if (typeof data[key] !== type) {
        throw new Error(`字段类型错误: ${key} 应该是 ${type}，实际是 ${typeof data[key]}`);
      }
    }
    
    return true;
  }

  /**
   * 创建测试环境快照
   */
  static createTestSnapshot(testName, data) {
    const snapshot = {
      testName,
      timestamp: new Date().toISOString(),
      data,
      environment: {
        nodeVersion: process.version,
        platform: process.platform,
        arch: process.arch
      }
    };

    const snapshotPath = path.join(__dirname, '../snapshots', `${testName}-${this.formatTimestamp()}.json`);
    
    // 确保目录存在
    fs.mkdirSync(path.dirname(snapshotPath), { recursive: true });
    fs.writeFileSync(snapshotPath, JSON.stringify(snapshot, null, 2));
    
    console.log(colors.blue(`📸 测试快照已保存: ${snapshotPath}`));
    return snapshotPath;
  }

  /**
   * 清理测试文件
   */
  static cleanupTestFiles(directory, pattern = /test-.*\.json$/) {
    try {
      const files = fs.readdirSync(directory);
      let cleanedCount = 0;
      
      for (const file of files) {
        if (pattern.test(file)) {
          fs.unlinkSync(path.join(directory, file));
          cleanedCount++;
        }
      }
      
      console.log(colors.green(`🧹 清理完成: 删除 ${cleanedCount} 个测试文件`));
      return cleanedCount;
    } catch (error) {
      console.log(colors.yellow(`⚠️  清理失败: ${error.message}`));
      return 0;
    }
  }

  /**
   * 打印测试统计
   */
  static printTestStats(stats) {
    console.log(colors.cyan('\n📊 测试统计:'));
    console.log(`   总测试数: ${stats.total}`);
    console.log(`   成功: ${colors.green(stats.passed)}`);
    console.log(`   失败: ${colors.red(stats.failed)}`);
    console.log(`   成功率: ${stats.passed / stats.total >= 0.8 ? colors.green(stats.passRate + '%') : colors.red(stats.passRate + '%')}`);
    
    if (stats.duration) {
      console.log(`   耗时: ${stats.duration}ms`);
    }
    
    if (stats.avgTime) {
      console.log(`   平均耗时: ${stats.avgTime}ms/测试`);
    }
    
    console.log();
  }

  /**
   * 检查端口是否可用
   */
  static async checkPortAvailable(port, host = 'localhost') {
    return new Promise((resolve) => {
      const net = require('net');
      const socket = new net.Socket();
      
      socket.setTimeout(1000);
      
      socket.on('connect', () => {
        socket.destroy();
        resolve(false); // 端口被占用
      });
      
      socket.on('timeout', () => {
        socket.destroy();
        resolve(true); // 端口可用
      });
      
      socket.on('error', () => {
        resolve(true); // 端口可用
      });
      
      socket.connect(port, host);
    });
  }

  /**
   * 等待服务启动
   */
  static async waitForService(url, maxWait = 60000, interval = 2000) {
    const startTime = Date.now();
    
    console.log(colors.yellow(`⏳ 等待服务启动: ${url}`));
    
    while (Date.now() - startTime < maxWait) {
      try {
        const response = await require('axios').get(url, { timeout: 5000 });
        if (response.status === 200) {
          console.log(colors.green('✅ 服务已启动'));
          return true;
        }
      } catch (error) {
        // 继续等待
      }
      
      await this.sleep(interval);
      process.stdout.write('.');
    }
    
    throw new Error(`服务启动超时: ${url}`);
  }
}

module.exports = { TestHelpers };
