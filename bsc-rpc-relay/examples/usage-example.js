const axios = require('axios');

// BSC RPC中继节点使用示例

class BSCRelayExample {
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

  // 示例1: 查询自定义地址余额
  async exampleCustomBalance() {
    console.log('\n=== 示例1: 查询自定义地址余额 ===');
    
    const customAddress = '0x1234567890123456789012345678901234567890';
    const balance = await this.sendRPC('eth_getBalance', [customAddress, 'latest']);
    
    if (balance && balance.result) {
      const balanceInWei = BigInt(balance.result);
      const balanceInEth = Number(balanceInWei) / 1e18;
      
      console.log(`地址: ${customAddress}`);
      console.log(`余额 (Wei): ${balance.result}`);
      console.log(`余额 (ETH): ${balanceInEth.toFixed(6)}`);
      console.log('✅ 这是自定义响应，不会查询真实区块链');
    }
  }

  // 示例2: 查询真实地址余额
  async exampleRealBalance() {
    console.log('\n=== 示例2: 查询真实地址余额 ===');
    
    // Binance热钱包地址
    const realAddress = '0x8894e0a0c962cb723c1976a4421c95949be2d4e3';
    const balance = await this.sendRPC('eth_getBalance', [realAddress, 'latest']);
    
    if (balance && balance.result) {
      const balanceInWei = BigInt(balance.result);
      const balanceInEth = Number(balanceInWei) / 1e18;
      
      console.log(`地址: ${realAddress}`);
      console.log(`余额 (Wei): ${balance.result}`);
      console.log(`余额 (ETH): ${balanceInEth.toFixed(6)}`);
      console.log('✅ 这是真实的BSC链上数据');
    }
  }

  // 示例3: 查询自定义合约
  async exampleCustomContract() {
    console.log('\n=== 示例3: 查询自定义合约 ===');
    
    const contractAddress = '0xabcdefabcdefabcdefabcdefabcdefabcdefabcd';
    
    // 查询合约代码
    const code = await this.sendRPC('eth_getCode', [contractAddress, 'latest']);
    console.log(`合约地址: ${contractAddress}`);
    console.log(`有合约代码: ${code?.result !== '0x' ? '是' : '否'}`);
    
    // 查询合约存储
    const storage = await this.sendRPC('eth_getStorageAt', [
      contractAddress,
      '0x0000000000000000000000000000000000000000000000000000000000000000',
      'latest'
    ]);
    console.log(`存储槽0的值: ${storage?.result}`);
    console.log('✅ 这是自定义的合约数据');
  }

  // 示例4: 查询自定义交易
  async exampleCustomTransaction() {
    console.log('\n=== 示例4: 查询自定义交易 ===');
    
    const txHash = '0x1111111111111111111111111111111111111111111111111111111111111111';
    const tx = await this.sendRPC('eth_getTransactionByHash', [txHash]);
    
    if (tx && tx.result) {
      console.log(`交易哈希: ${txHash}`);
      console.log(`发送方: ${tx.result.from}`);
      console.log(`接收方: ${tx.result.to}`);
      console.log(`金额: ${tx.result.value}`);
      console.log(`区块号: ${tx.result.blockNumber}`);
      console.log('✅ 这是自定义的交易数据');
    }
  }

  // 示例5: 获取最新区块信息
  async exampleLatestBlock() {
    console.log('\n=== 示例5: 获取最新区块信息 ===');
    
    const blockNumber = await this.sendRPC('eth_blockNumber');
    console.log(`最新区块号: ${blockNumber?.result}`);
    
    const chainId = await this.sendRPC('eth_chainId');
    console.log(`链ID: ${chainId?.result} (BSC主网)`);
    
    const gasPrice = await this.sendRPC('eth_gasPrice');
    if (gasPrice && gasPrice.result) {
      const gasPriceGwei = Number(BigInt(gasPrice.result)) / 1e9;
      console.log(`Gas价格: ${gasPrice.result} (${gasPriceGwei.toFixed(2)} Gwei)`);
    }
    
    console.log('✅ 这些是真实的BSC链上数据');
  }

  // 示例6: 动态添加自定义地址
  async exampleAddCustomAddress() {
    console.log('\n=== 示例6: 动态添加自定义地址 ===');
    
    const newAddress = '0x9999999999999999999999999999999999999999';
    const customData = {
      description: '动态添加的测试地址',
      balance: '0x56bc75e2d630eb20', // 100 ETH
      nonce: '0xa',
      code: '0x'
    };
    
    try {
      // 添加自定义地址
      const addResponse = await axios.post(`${this.relayUrl}/admin/custom-address`, {
        address: newAddress,
        data: customData
      });
      
      console.log(`添加自定义地址: ${addResponse.data.success ? '成功' : '失败'}`);
      
      if (addResponse.data.success) {
        // 查询新添加的地址
        const balance = await this.sendRPC('eth_getBalance', [newAddress, 'latest']);
        const balanceInEth = Number(BigInt(balance.result)) / 1e18;
        
        console.log(`新地址: ${newAddress}`);
        console.log(`余额: ${balanceInEth} ETH`);
        
        // 删除自定义地址
        const deleteResponse = await axios.delete(`${this.relayUrl}/admin/custom-address/${newAddress}`);
        console.log(`删除自定义地址: ${deleteResponse.data.success ? '成功' : '失败'}`);
      }
    } catch (error) {
      console.error('管理操作失败:', error.message);
    }
  }

  // 运行所有示例
  async runAllExamples() {
    console.log('🚀 BSC RPC中继节点使用示例');
    console.log(`连接到: ${this.relayUrl}`);
    
    try {
      await this.exampleCustomBalance();
      await this.exampleRealBalance();
      await this.exampleCustomContract();
      await this.exampleCustomTransaction();
      await this.exampleLatestBlock();
      await this.exampleAddCustomAddress();
      
      console.log('\n🎉 所有示例运行完成！');
      
    } catch (error) {
      console.error('示例运行失败:', error.message);
    }
  }
}

// 运行示例
if (require.main === module) {
  const relayUrl = process.argv[2] || 'http://localhost:8545';
  const example = new BSCRelayExample(relayUrl);
  example.runAllExamples();
}

module.exports = BSCRelayExample;
