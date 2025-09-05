#!/usr/bin/env node

const fs = require('fs');
const { SaaSApiClient } = require('./utils/api-client');

async function testSignatureWorkflow() {
  console.log('🔧 测试RSA签名工作流...\n');

  try {
    // 1. 读取测试密钥
    const privateKey = fs.readFileSync('./test-enterprise-private-key.pem', 'utf8');
    const publicKey = fs.readFileSync('./test-enterprise-public-key.pem', 'utf8');
    
    console.log('✅ 成功读取测试密钥对');

    // 2. 使用之前注册的企业
    const apiClient = new SaaSApiClient('http://localhost:3000/api/external');
    const apiKey = 'ak_69623dcb050a5dbc2d6f43a4b9cee7231f9f6898021eda52243db187d2239799';
    const apiSecret = 'as_551147523463e5b5c1df0c58feb8fbb4d0f65c73ab1518c7c6c0ae8208814a49';
    apiClient.setEnterpriseAuth(apiKey);

    // 3. 上传公钥
    console.log('\n📤 上传企业公钥...');
    const uploadResult = await apiClient.client.post('/management/upload-public-key', {
      publicKey: publicKey,
      keyName: 'test-key'
    });

    if (uploadResult.data.success) {
      console.log('✅ 公钥上传成功');
    } else {
      console.log('❌ 公钥上传失败:', uploadResult.data.message);
      return;
    }

    // 4. 测试签名生成
    console.log('\n🔐 测试RSA签名生成...');
    const timestamp = Date.now().toString();
    const nonce = Math.random().toString(36).substring(2, 15);
    
    const testData = {
      uid: 'testuser001',
      targetAddress: '0x9394663eDCDB09eB45b3c6E3901E4dd982F4Ce54',
      amount: '100000000000000000', // 0.1 ETH in wei
      tokenId: '65535',
      chainId: '97',
      orderNo: 'testorder' + Date.now()
    };

    // 构建完整的签名参数（包含apiKey, apiSecret, timestamp, nonce和请求体）
    const signatureParams = {
      apiKey: apiKey,
      apiSecret: apiSecret,
      timestamp: timestamp,
      nonce: nonce,
      ...testData
    };

    const signature = apiClient.generateRSASignature(signatureParams, privateKey);
    console.log('✅ 签名生成成功:', signature.substring(0, 50) + '...');

    // 5. 测试带签名的API调用
    console.log('\n🚀 测试提现申请（带真实签名）...');
    
    const withdrawalResult = await apiClient.client.post('/withdrawal/request', testData, {
      headers: {
        'x-paymaster-timestamp': timestamp,
        'x-paymaster-nonce': nonce,
        'x-paymaster-signature': signature
      }
    });

    if (withdrawalResult.data.success) {
      console.log('✅ 提现申请成功:', withdrawalResult.data.data);
    } else {
      console.log('❌ 提现申请失败:', withdrawalResult.data.message);
    }

    // 6. 测试生成钱包地址
    console.log('\n🏦 测试生成充值地址...');
    const addressTimestamp = Date.now().toString();
    const addressNonce = Math.random().toString(36).substring(2, 15);
    
    const addressData = {
      uid: 'testuser001',
      chainId: '97',
      tokenId: '65535'
    };

    // 构建地址生成的签名参数
    const addressSignatureParams = {
      apiKey: apiKey,
      apiSecret: apiSecret,
      timestamp: addressTimestamp,
      nonce: addressNonce,
      ...addressData
    };

    const addressSignature = apiClient.generateRSASignature(addressSignatureParams, privateKey);
    
    const addressResult = await apiClient.client.post('/deposit/generate-address', addressData, {
      headers: {
        'x-paymaster-timestamp': addressTimestamp,
        'x-paymaster-nonce': addressNonce,
        'x-paymaster-signature': addressSignature
      }
    });

    if (addressResult.data.success) {
      console.log('✅ 充值地址生成成功:', addressResult.data.data);
    } else {
      console.log('❌ 充值地址生成失败:', addressResult.data.message);
    }

  } catch (error) {
    console.error('❌ 测试失败:', error.response?.data || error.message);
  }
}

testSignatureWorkflow();
