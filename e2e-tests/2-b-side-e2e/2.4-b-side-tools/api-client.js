/**
 * B端专用API客户端
 * 专门用于B端用户的API调用和签名
 */
const colors = require('colors');
const { SaaSApiClient } = require('../../utils/api-client');
const { CryptoUtils } = require('../../utils/crypto-utils');

class BSideApiClient extends SaaSApiClient {
  constructor() {
    super();
    this.enterpriseKeyPair = null;
  }

  /**
   * 生成企业密钥对
   */
  generateEnterpriseKeys() {
    this.enterpriseKeyPair = CryptoUtils.generateRSAKeyPair();
    console.log(colors.green('🔑 企业密钥对已生成'));
    return this.enterpriseKeyPair;
  }

  /**
   * 使用企业私钥签名
   */
  signWithEnterpriseKey(data) {
    if (!this.enterpriseKeyPair) {
      throw new Error('企业密钥对未生成，请先调用generateEnterpriseKeys()');
    }
    
    return CryptoUtils.signWithRSA(data, this.enterpriseKeyPair.privateKey);
  }

  /**
   * 企业注册（带自动密钥生成）
   */
  async registerEnterpriseWithKeys(enterpriseData) {
    try {
      // 生成密钥对
      this.generateEnterpriseKeys();
      
      // 添加公钥到注册数据
      const registrationData = {
        ...enterpriseData,
        publicKey: this.enterpriseKeyPair.publicKey
      };

      const result = await this.registerEnterprise(registrationData);
      
      if (result.success) {
        // 保存完整的企业信息
        const enterpriseInfo = {
          ...result.data,
          keyPair: this.enterpriseKeyPair,
          registrationData: enterpriseData
        };

        console.log(colors.green('✅ 企业注册成功（含密钥对）'));
        console.log(`   企业ID: ${result.data.enterpriseId}`);
        console.log(`   API Key: ${result.data.apiKey}`);
        console.log(`   公钥长度: ${this.enterpriseKeyPair.publicKey.length} 字符\n`);

        return enterpriseInfo;
      } else {
        throw new Error(result.message);
      }

    } catch (error) {
      console.log(colors.red(`❌ 企业注册失败: ${error.message}`));
      throw error;
    }
  }

  /**
   * 安全API调用（自动签名）
   */
  async secureApiCall(endpoint, data, method = 'POST') {
    try {
      if (!this.enterpriseKeyPair) {
        throw new Error('企业密钥对未设置');
      }

      // 自动生成签名
      const signature = this.signWithEnterpriseKey(data);
      const requestData = { ...data, signature };

      let response;
      switch (method.toUpperCase()) {
        case 'POST':
          response = await this.client.post(endpoint, requestData);
          break;
        case 'PUT':
          response = await this.client.put(endpoint, requestData);
          break;
        case 'GET':
          response = await this.client.get(endpoint, { params: requestData });
          break;
        default:
          throw new Error(`不支持的HTTP方法: ${method}`);
      }

      return response.data;

    } catch (error) {
      console.log(colors.red(`❌ 安全API调用失败: ${error.message}`));
      throw error;
    }
  }

  /**
   * 批量生成充值地址
   */
  async batchGenerateAddresses(userList, chainId, tokenId) {
    console.log(colors.cyan(`📍 批量生成 ${userList.length} 个充值地址...\n`));

    const results = [];
    
    for (let i = 0; i < userList.length; i++) {
      const user = userList[i];
      
      try {
        console.log(colors.yellow(`🔄 生成地址 ${i + 1}/${userList.length}: ${user.uid}`));
        
        const addressData = { uid: user.uid, chainId, tokenId };
        const result = await this.secureApiCall('/deposit/generate-address', addressData);
        
        if (result.success) {
          results.push({
            uid: user.uid,
            address: result.data.address,
            success: true
          });
          
          console.log(colors.green(`   ✅ ${result.data.address}`));
        } else {
          results.push({
            uid: user.uid,
            success: false,
            error: result.message
          });
          
          console.log(colors.red(`   ❌ ${result.message}`));
        }

      } catch (error) {
        results.push({
          uid: user.uid,
          success: false,
          error: error.message
        });
        
        console.log(colors.red(`   ❌ ${error.message}`));
      }

      // 避免请求过快
      if (i < userList.length - 1) {
        await this.sleep(500);
      }
    }

    const successCount = results.filter(r => r.success).length;
    console.log(colors.cyan(`\n📊 批量生成结果: ${successCount}/${userList.length} 成功\n`));

    return results;
  }

  /**
   * 批量创建提现申请
   */
  async batchCreateWithdrawals(withdrawalList) {
    console.log(colors.cyan(`💸 批量创建 ${withdrawalList.length} 个提现申请...\n`));

    const results = [];
    
    for (let i = 0; i < withdrawalList.length; i++) {
      const withdrawal = withdrawalList[i];
      
      try {
        console.log(colors.yellow(`🔄 创建提现 ${i + 1}/${withdrawalList.length}: ${withdrawal.uid}`));
        
        const result = await this.secureApiCall('/withdrawal/request', withdrawal);
        
        if (result.success) {
          results.push({
            ...withdrawal,
            withdrawalId: result.data.withdrawalId,
            orderNo: result.data.orderNo,
            success: true
          });
          
          console.log(colors.green(`   ✅ ${result.data.orderNo}`));
        } else {
          results.push({
            ...withdrawal,
            success: false,
            error: result.message
          });
          
          console.log(colors.red(`   ❌ ${result.message}`));
        }

      } catch (error) {
        results.push({
          ...withdrawal,
          success: false,
          error: error.message
        });
        
        console.log(colors.red(`   ❌ ${error.message}`));
      }

      await this.sleep(500);
    }

    const successCount = results.filter(r => r.success).length;
    console.log(colors.cyan(`\n📊 批量提现结果: ${successCount}/${withdrawalList.length} 成功\n`));

    return results;
  }

  /**
   * 完整业务流程测试
   */
  async runCompleteBusinessFlow(testUser) {
    console.log(colors.cyan(`🔄 执行完整业务流程: ${testUser.uid}...\n`));

    const flowResults = {
      user: testUser,
      steps: {},
      success: true,
      startTime: Date.now()
    };

    try {
      // 1. 生成充值地址
      console.log(colors.yellow('1️⃣ 生成充值地址...'));
      const addressResult = await this.secureApiCall('/deposit/generate-address', {
        uid: testUser.uid,
        chainId: this.config.blockchain.chainId,
        tokenId: '0x01'
      });
      
      if (addressResult.success) {
        flowResults.steps.depositAddress = {
          success: true,
          address: addressResult.data.address
        };
        console.log(colors.green(`   ✅ 地址: ${addressResult.data.address}\n`));
      } else {
        throw new Error(`生成充值地址失败: ${addressResult.message}`);
      }

      // 2. 创建支付订单
      console.log(colors.yellow('2️⃣ 创建支付订单...'));
      const orderData = {
        orderId: `flow_test_${testUser.uid}_${Date.now()}`,
        uid: testUser.uid,
        orderDetails: {
          productName: '测试商品',
          quantity: 1,
          price: '0.05'
        },
        requestAmount: '50000000000000000', // 0.05 BNB
        tokenId: '0x01',
        supportedChains: [this.config.blockchain.chainId],
        timeoutMinutes: 30
      };

      const orderResult = await this.secureApiCall('/order/create', orderData);
      
      if (orderResult.success) {
        flowResults.steps.paymentOrder = {
          success: true,
          orderId: orderData.orderId,
          paymentAddress: orderResult.data.paymentAddress
        };
        console.log(colors.green(`   ✅ 订单: ${orderData.orderId}\n`));
      } else {
        console.log(colors.yellow(`   ⚠️  订单创建失败: ${orderResult.message}\n`));
        flowResults.steps.paymentOrder = { success: false, error: orderResult.message };
      }

      // 3. 创建提现申请
      console.log(colors.yellow('3️⃣ 创建提现申请...'));
      const withdrawalData = {
        uid: testUser.uid,
        targetAddress: '0x742d35Cc6634C0532925a3b8D0000000000000000',
        amount: '20000000000000000', // 0.02 BNB
        tokenId: '0x01',
        chainId: this.config.blockchain.chainId
      };

      const withdrawalResult = await this.secureApiCall('/withdrawal/request', withdrawalData);
      
      if (withdrawalResult.success) {
        flowResults.steps.withdrawal = {
          success: true,
          withdrawalId: withdrawalResult.data.withdrawalId,
          orderNo: withdrawalResult.data.orderNo
        };
        console.log(colors.green(`   ✅ 提现: ${withdrawalResult.data.orderNo}\n`));
      } else {
        console.log(colors.yellow(`   ⚠️  提现申请失败: ${withdrawalResult.message}\n`));
        flowResults.steps.withdrawal = { success: false, error: withdrawalResult.message };
      }

      // 4. 查询记录
      console.log(colors.yellow('4️⃣ 查询业务记录...'));
      
      const queries = [
        { name: '充值记录', endpoint: '/management/deposit-records' },
        { name: '提现记录', endpoint: '/management/withdrawal-records' },
        { name: '订单记录', endpoint: '/management/order-records' }
      ];

      for (const query of queries) {
        try {
          const queryResult = await this.client.get(query.endpoint);
          flowResults.steps[`query_${query.name}`] = {
            success: queryResult.data.success,
            count: queryResult.data.data?.length || 0
          };
          console.log(colors.green(`   ✅ ${query.name}: ${queryResult.data.data?.length || 0} 条记录`));
        } catch (error) {
          flowResults.steps[`query_${query.name}`] = { success: false, error: error.message };
          console.log(colors.yellow(`   ⚠️  ${query.name}: ${error.message}`));
        }
      }

      flowResults.endTime = Date.now();
      flowResults.duration = flowResults.endTime - flowResults.startTime;

      console.log(colors.green(`\n🎉 完整业务流程测试完成 (${flowResults.duration}ms)\n`));

      return flowResults;

    } catch (error) {
      flowResults.success = false;
      flowResults.error = error.message;
      flowResults.endTime = Date.now();
      flowResults.duration = flowResults.endTime - flowResults.startTime;

      console.log(colors.red(`❌ 业务流程测试失败: ${error.message}`));
      throw error;
    }
  }

  /**
   * 获取企业密钥信息
   */
  getEnterpriseKeyInfo() {
    if (!this.enterpriseKeyPair) {
      return null;
    }

    return {
      publicKeyLength: this.enterpriseKeyPair.publicKey.length,
      privateKeyLength: this.enterpriseKeyPair.privateKey.length,
      keySize: this.enterpriseKeyPair.keySize
    };
  }
}

module.exports = { BSideApiClient };
