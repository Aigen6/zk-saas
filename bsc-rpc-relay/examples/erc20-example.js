const axios = require('axios');

// ERC20合约调用示例

class ERC20Example {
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

  // 发送eth_call请求
  async sendEthCall(to, data, blockTag = 'latest') {
    return await this.sendRPC('eth_call', [{ to, data }, blockTag]);
  }

  // 编码balanceOf调用数据
  encodeBalanceOf(address) {
    // balanceOf(address) = 0x70a08231
    const methodId = '0x70a08231';
    const paddedAddress = address.slice(2).padStart(64, '0');
    return methodId + paddedAddress;
  }

  // 编码allowance调用数据
  encodeAllowance(owner, spender) {
    // allowance(address,address) = 0xdd62ed3e
    const methodId = '0xdd62ed3e';
    const paddedOwner = owner.slice(2).padStart(64, '0');
    const paddedSpender = spender.slice(2).padStart(64, '0');
    return methodId + paddedOwner + paddedSpender;
  }

  // 解析返回值
  parseReturnValue(result) {
    if (!result || result === '0x') {
      return '0';
    }
    // 移除0x前缀并转换为BigInt
    return BigInt('0x' + result.slice(2)).toString();
  }

  // 示例1: 查询USDT余额（自定义响应）
  async exampleUSDTBalance() {
    console.log('\n=== 示例1: 查询USDT余额（自定义响应） ===');
    
    const usdtContract = '0x55d398326f99059ff775485246999027b3197955'; // BSC USDT
    const userAddress = '0x1234567890123456789012345678901234567890';
    
    const callData = this.encodeBalanceOf(userAddress);
    const result = await this.sendEthCall(usdtContract, callData);
    
    if (result && result.result) {
      const balance = this.parseReturnValue(result.result);
      const balanceInTokens = Number(balance) / 1e18; // USDT有18位小数
      
      console.log(`合约地址: ${usdtContract}`);
      console.log(`用户地址: ${userAddress}`);
      console.log(`余额 (Wei): ${balance}`);
      console.log(`余额 (USDT): ${balanceInTokens.toFixed(6)}`);
      console.log('✅ 这是自定义的USDT余额响应');
    } else {
      console.log('❌ 查询失败');
    }
  }

  // 示例2: 查询BUSD余额（自定义响应）
  async exampleBUSDBalance() {
    console.log('\n=== 示例2: 查询BUSD余额（自定义响应） ===');
    
    const busdContract = '0xe9e7cea3dedca5984780bafc599bd69add087d56'; // BSC BUSD
    const userAddress = '0x1234567890123456789012345678901234567890';
    
    const callData = this.encodeBalanceOf(userAddress);
    const result = await this.sendEthCall(busdContract, callData);
    
    if (result && result.result) {
      const balance = this.parseReturnValue(result.result);
      const balanceInTokens = Number(balance) / 1e18;
      
      console.log(`合约地址: ${busdContract}`);
      console.log(`用户地址: ${userAddress}`);
      console.log(`余额 (Wei): ${balance}`);
      console.log(`余额 (BUSD): ${balanceInTokens.toFixed(6)}`);
      console.log('✅ 这是自定义的BUSD余额响应');
    } else {
      console.log('❌ 查询失败');
    }
  }

  // 示例3: 查询授权额度
  async exampleAllowance() {
    console.log('\n=== 示例3: 查询USDT授权额度（自定义响应） ===');
    
    const usdtContract = '0x55d398326f99059ff775485246999027b3197955';
    const owner = '0x1234567890123456789012345678901234567890';
    const spender = '0xabcdefabcdefabcdefabcdefabcdefabcdefabcd';
    
    const callData = this.encodeAllowance(owner, spender);
    const result = await this.sendEthCall(usdtContract, callData);
    
    if (result && result.result) {
      const allowance = this.parseReturnValue(result.result);
      const isUnlimited = allowance === '115792089237316195423570985008687907853269984665640564039457584007913129639935';
      
      console.log(`合约地址: ${usdtContract}`);
      console.log(`所有者: ${owner}`);
      console.log(`被授权者: ${spender}`);
      console.log(`授权额度: ${isUnlimited ? '无限制' : (Number(allowance) / 1e18).toFixed(6)}`);
      console.log('✅ 这是自定义的授权额度响应');
    } else {
      console.log('❌ 查询失败');
    }
  }

  // 示例4: 查询代币信息
  async exampleTokenInfo() {
    console.log('\n=== 示例4: 查询代币信息（自定义响应） ===');
    
    const usdtContract = '0x55d398326f99059ff775485246999027b3197955';
    
    // 查询name()
    const nameResult = await this.sendEthCall(usdtContract, '0x06fdde03');
    
    // 查询symbol()
    const symbolResult = await this.sendEthCall(usdtContract, '0x95d89b41');
    
    // 查询decimals()
    const decimalsResult = await this.sendEthCall(usdtContract, '0x313ce567');
    
    // 查询totalSupply()
    const totalSupplyResult = await this.sendEthCall(usdtContract, '0x18160ddd');
    
    console.log(`合约地址: ${usdtContract}`);
    
    if (nameResult && nameResult.result) {
      console.log(`名称: 从自定义配置返回`);
    }
    
    if (symbolResult && symbolResult.result) {
      console.log(`符号: 从自定义配置返回`);
    }
    
    if (decimalsResult && decimalsResult.result) {
      const decimals = parseInt(decimalsResult.result, 16);
      console.log(`小数位数: ${decimals}`);
    }
    
    if (totalSupplyResult && totalSupplyResult.result) {
      const totalSupply = this.parseReturnValue(totalSupplyResult.result);
      console.log(`总供应量: ${totalSupply}`);
    }
    
    console.log('✅ 这些是自定义的代币信息响应');
  }

  // 示例5: 查询真实合约（转发到上游）
  async exampleRealContract() {
    console.log('\n=== 示例5: 查询真实合约（转发到上游） ===');
    
    // 使用一个未配置的合约地址，会转发到上游节点
    const pancakeContract = '0x10ed43c718714eb63d5aa57b78b54704e256024e'; // PancakeSwap Router
    const userAddress = '0x8894e0a0c962cb723c1976a4421c95949be2d4e3';
    
    const callData = this.encodeBalanceOf(userAddress);
    const result = await this.sendEthCall(pancakeContract, callData);
    
    console.log(`合约地址: ${pancakeContract}`);
    console.log(`用户地址: ${userAddress}`);
    
    if (result && result.result) {
      const balance = this.parseReturnValue(result.result);
      console.log(`余额: ${balance}`);
      console.log('✅ 这是真实的链上数据（转发到上游节点）');
    } else if (result && result.error) {
      console.log(`错误: ${result.error.message}`);
      console.log('✅ 这是上游节点返回的错误');
    } else {
      console.log('❌ 查询失败');
    }
  }

  // 示例6: 动态添加ERC20配置
  async exampleAddERC20Config() {
    console.log('\n=== 示例6: 动态添加ERC20配置 ===');
    
    const newContract = '0x1111111111111111111111111111111111111111';
    const contractData = {
      description: '测试代币',
      symbol: 'TEST',
      decimals: 18,
      name: 'Test Token',
      totalSupply: '0x52b7d2dcc80cd2e4000000',
      balances: {
        '0x1234567890123456789012345678901234567890': '0x1bc16d674ec80000',
        '0x8894e0a0c962cb723c1976a4421c95949be2d4e3': '0x6c6b935b8bbd400000'
      },
      allowances: {}
    };
    
    try {
      // 添加ERC20合约配置
      const addResponse = await axios.post(`${this.relayUrl}/admin/erc20-contract`, {
        address: newContract,
        data: contractData
      });
      
      console.log(`添加ERC20合约: ${addResponse.data.success ? '成功' : '失败'}`);
      
      if (addResponse.data.success) {
        // 测试新添加的合约
        const callData = this.encodeBalanceOf('0x1234567890123456789012345678901234567890');
        const balanceResult = await this.sendEthCall(newContract, callData);
        
        if (balanceResult && balanceResult.result) {
          const balance = this.parseReturnValue(balanceResult.result);
          const balanceInTokens = Number(balance) / 1e18;
          
          console.log(`新合约地址: ${newContract}`);
          console.log(`余额: ${balanceInTokens} TEST`);
        }
        
        // 删除测试合约
        const deleteResponse = await axios.delete(`${this.relayUrl}/admin/erc20-contract/${newContract}`);
        console.log(`删除ERC20合约: ${deleteResponse.data.success ? '成功' : '失败'}`);
      }
    } catch (error) {
      console.error('ERC20配置管理失败:', error.message);
    }
  }

  // 示例7: 更新ERC20余额
  async exampleUpdateBalance() {
    console.log('\n=== 示例7: 更新ERC20余额 ===');
    
    const usdtContract = '0x55d398326f99059ff775485246999027b3197955';
    const userAddress = '0x1234567890123456789012345678901234567890';
    const newBalance = '0x21e19e0c9bab2400000'; // 10000 USDT
    
    try {
      // 更新余额
      const updateResponse = await axios.put(`${this.relayUrl}/admin/erc20-balance`, {
        contractAddress: usdtContract,
        userAddress: userAddress,
        balance: newBalance
      });
      
      console.log(`更新余额: ${updateResponse.data.success ? '成功' : '失败'}`);
      
      if (updateResponse.data.success) {
        // 验证更新后的余额
        const callData = this.encodeBalanceOf(userAddress);
        const result = await this.sendEthCall(usdtContract, callData);
        
        if (result && result.result) {
          const balance = this.parseReturnValue(result.result);
          const balanceInTokens = Number(balance) / 1e18;
          
          console.log(`用户地址: ${userAddress}`);
          console.log(`新余额: ${balanceInTokens.toFixed(6)} USDT`);
          console.log('✅ 余额更新成功');
        }
      }
    } catch (error) {
      console.error('更新余额失败:', error.message);
    }
  }

  // 运行所有示例
  async runAllExamples() {
    console.log('🚀 ERC20合约调用示例');
    console.log(`连接到: ${this.relayUrl}`);
    
    try {
      await this.exampleUSDTBalance();
      await this.exampleBUSDBalance();
      await this.exampleAllowance();
      await this.exampleTokenInfo();
      await this.exampleRealContract();
      await this.exampleAddERC20Config();
      await this.exampleUpdateBalance();
      
      console.log('\n🎉 所有ERC20示例运行完成！');
      
    } catch (error) {
      console.error('示例运行失败:', error.message);
    }
  }
}

// 运行示例
if (require.main === module) {
  const relayUrl = process.argv[2] || 'http://localhost:8545';
  const example = new ERC20Example(relayUrl);
  example.runAllExamples();
}

module.exports = ERC20Example;
