const axios = require('axios');

class BSCRelayTester {
  constructor(relayUrl = 'http://localhost:8545') {
    this.relayUrl = relayUrl;
  }

  // 发送RPC请求
  async sendRPC(method, params = [], id = 1) {
    try {
      const response = await axios.post(this.relayUrl, {
        jsonrpc: '2.0',
        method,
        params,
        id
      });
      return response.data;
    } catch (error) {
      console.error(`RPC请求失败: ${error.message}`);
      return null;
    }
  }

  // 测试基本RPC功能
  async testBasicRPC() {
    console.log('\n=== 测试基本RPC功能 ===');
    
    // 测试获取最新区块号
    const blockNumber = await this.sendRPC('eth_blockNumber');
    console.log('最新区块号:', blockNumber?.result);
    
    // 测试获取链ID
    const chainId = await this.sendRPC('eth_chainId');
    console.log('链ID:', chainId?.result);
    
    // 测试获取gas价格
    const gasPrice = await this.sendRPC('eth_gasPrice');
    console.log('Gas价格:', gasPrice?.result);
    
    return blockNumber && chainId && gasPrice;
  }

  // 测试自定义地址响应
  async testCustomAddresses() {
    console.log('\n=== 测试自定义地址响应 ===');
    
    const testAddress = '0x1234567890123456789012345678901234567890';
    
    // 测试余额查询
    const balance = await this.sendRPC('eth_getBalance', [testAddress, 'latest']);
    console.log(`自定义地址 ${testAddress} 余额:`, balance?.result);
    
    // 测试nonce查询
    const nonce = await this.sendRPC('eth_getTransactionCount', [testAddress, 'latest']);
    console.log(`自定义地址 ${testAddress} nonce:`, nonce?.result);
    
    // 测试代码查询
    const code = await this.sendRPC('eth_getCode', [testAddress, 'latest']);
    console.log(`自定义地址 ${testAddress} 代码长度:`, code?.result?.length || 0);
    
    return balance && nonce && code;
  }

  // 测试合约地址
  async testCustomContract() {
    console.log('\n=== 测试自定义合约地址 ===');
    
    const contractAddress = '0xabcdefabcdefabcdefabcdefabcdefabcdefabcd';
    
    // 测试合约代码
    const code = await this.sendRPC('eth_getCode', [contractAddress, 'latest']);
    console.log(`合约地址 ${contractAddress} 有代码:`, code?.result !== '0x');
    
    // 测试存储查询
    const storage = await this.sendRPC('eth_getStorageAt', [
      contractAddress, 
      '0x0000000000000000000000000000000000000000000000000000000000000000', 
      'latest'
    ]);
    console.log(`合约存储值:`, storage?.result);
    
    return code && storage;
  }

  // 测试自定义交易
  async testCustomTransaction() {
    console.log('\n=== 测试自定义交易 ===');
    
    const txHash = '0x1111111111111111111111111111111111111111111111111111111111111111';
    
    const tx = await this.sendRPC('eth_getTransactionByHash', [txHash]);
    console.log(`自定义交易 ${txHash}:`, tx?.result ? '找到' : '未找到');
    
    if (tx?.result) {
      console.log('交易详情:', {
        from: tx.result.from,
        to: tx.result.to,
        value: tx.result.value,
        blockNumber: tx.result.blockNumber
      });
    }
    
    return tx;
  }

  // 测试普通地址（应该转发到上游）
  async testNormalAddress() {
    console.log('\n=== 测试普通地址（转发到上游） ===');
    
    // 使用一个真实的BSC地址
    const realAddress = '0x8894e0a0c962cb723c1976a4421c95949be2d4e3'; // Binance Hot Wallet
    
    const balance = await this.sendRPC('eth_getBalance', [realAddress, 'latest']);
    console.log(`真实地址 ${realAddress} 余额:`, balance?.result);
    
    return balance;
  }

  // 测试健康检查
  async testHealthCheck() {
    console.log('\n=== 测试健康检查 ===');
    
    try {
      const response = await axios.get(`${this.relayUrl}/health`);
      console.log('健康检查状态:', response.data.status);
      console.log('上游节点状态:', response.data.summary);
      return response.data.status === 'healthy';
    } catch (error) {
      console.error('健康检查失败:', error.message);
      return false;
    }
  }

  // 测试状态信息
  async testStatus() {
    console.log('\n=== 测试状态信息 ===');
    
    try {
      const response = await axios.get(`${this.relayUrl}/status`);
      console.log('服务状态:', {
        service: response.data.service,
        version: response.data.version,
        uptime: `${Math.floor(response.data.uptime)}秒`,
        customResponses: response.data.customResponses
      });
      return true;
    } catch (error) {
      console.error('获取状态失败:', error.message);
      return false;
    }
  }

  // 测试管理接口
  async testAdminAPI() {
    console.log('\n=== 测试管理接口 ===');
    
    try {
      // 添加自定义地址
      const newAddress = '0x9999999999999999999999999999999999999999';
      const addResponse = await axios.post(`${this.relayUrl}/admin/custom-address`, {
        address: newAddress,
        data: {
          description: '测试添加的地址',
          balance: '0x56bc75e2d630eb20',
          nonce: '0xa',
          code: '0x'
        }
      });
      console.log('添加自定义地址:', addResponse.data.success ? '成功' : '失败');
      
      // 测试新添加的地址
      const balance = await this.sendRPC('eth_getBalance', [newAddress, 'latest']);
      console.log(`新地址余额:`, balance?.result);
      
      // 删除自定义地址
      const deleteResponse = await axios.delete(`${this.relayUrl}/admin/custom-address/${newAddress}`);
      console.log('删除自定义地址:', deleteResponse.data.success ? '成功' : '失败');
      
      return addResponse.data.success && deleteResponse.data.success;
    } catch (error) {
      console.error('管理接口测试失败:', error.message);
      return false;
    }
  }

  // 运行所有测试
  async runAllTests() {
    console.log('🚀 开始测试BSC RPC中继节点...');
    console.log(`测试目标: ${this.relayUrl}`);
    
    const results = {};
    
    try {
      results.health = await this.testHealthCheck();
      results.status = await this.testStatus();
      results.basicRPC = await this.testBasicRPC();
      results.customAddresses = await this.testCustomAddresses();
      results.customContract = await this.testCustomContract();
      results.customTransaction = await this.testCustomTransaction();
      results.normalAddress = await this.testNormalAddress();
      results.adminAPI = await this.testAdminAPI();
      
      console.log('\n=== 测试结果汇总 ===');
      Object.entries(results).forEach(([test, passed]) => {
        console.log(`${test}: ${passed ? '✅ 通过' : '❌ 失败'}`);
      });
      
      const passedCount = Object.values(results).filter(Boolean).length;
      const totalCount = Object.keys(results).length;
      
      console.log(`\n总体结果: ${passedCount}/${totalCount} 测试通过`);
      
      if (passedCount === totalCount) {
        console.log('🎉 所有测试都通过了！');
      } else {
        console.log('⚠️  部分测试失败，请检查日志');
      }
      
    } catch (error) {
      console.error('测试过程中发生错误:', error.message);
    }
  }
}

// 运行测试
if (require.main === module) {
  const relayUrl = process.argv[2] || 'http://localhost:8545';
  const tester = new BSCRelayTester(relayUrl);
  
  // 等待一下让服务器启动
  setTimeout(() => {
    tester.runAllTests();
  }, 2000);
}

module.exports = BSCRelayTester;
