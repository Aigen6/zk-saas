/**
 * 加密工具类
 * 提供RSA签名、验证、AES加密等功能
 */
const crypto = require('crypto');
const forge = require('node-forge');

class CryptoUtils {
  /**
   * 生成RSA密钥对
   */
  static generateRSAKeyPair(keySize = 2048) {
    try {
      const keypair = forge.pki.rsa.generateKeyPair({ bits: keySize });
      
      const publicKeyPem = forge.pki.publicKeyToPem(keypair.publicKey);
      const privateKeyPem = forge.pki.privateKeyToPem(keypair.privateKey);
      
      return {
        publicKey: publicKeyPem,
        privateKey: privateKeyPem,
        keySize
      };
    } catch (error) {
      throw new Error(`生成RSA密钥对失败: ${error.message}`);
    }
  }

  /**
   * RSA签名
   */
  static signWithRSA(data, privateKeyPem) {
    try {
      const dataString = typeof data === 'string' ? data : JSON.stringify(data);
      
      // 使用Node.js crypto模块
      const sign = crypto.createSign('SHA256');
      sign.update(dataString);
      const signature = sign.sign(privateKeyPem, 'base64');
      
      return signature;
    } catch (error) {
      throw new Error(`RSA签名失败: ${error.message}`);
    }
  }

  /**
   * RSA签名验证
   */
  static verifyRSASignature(data, signature, publicKeyPem) {
    try {
      const dataString = typeof data === 'string' ? data : JSON.stringify(data);
      
      const verify = crypto.createVerify('SHA256');
      verify.update(dataString);
      const isValid = verify.verify(publicKeyPem, signature, 'base64');
      
      return isValid;
    } catch (error) {
      throw new Error(`RSA签名验证失败: ${error.message}`);
    }
  }

  /**
   * 生成以太坊私钥和地址
   */
  static generateEthereumKeyPair() {
    const privateKey = crypto.randomBytes(32).toString('hex');
    const wallet = new (require('ethers')).Wallet(privateKey);
    
    return {
      privateKey: privateKey,
      address: wallet.address,
      publicKey: wallet.publicKey
    };
  }

  /**
   * 以太坊消息签名
   */
  static signEthereumMessage(message, privateKey) {
    try {
      const wallet = new (require('ethers')).Wallet(privateKey);
      return wallet.signMessage(message);
    } catch (error) {
      throw new Error(`以太坊消息签名失败: ${error.message}`);
    }
  }

  /**
   * 验证以太坊签名
   */
  static verifyEthereumSignature(message, signature, expectedAddress) {
    try {
      const recoveredAddress = require('ethers').verifyMessage(message, signature);
      return recoveredAddress.toLowerCase() === expectedAddress.toLowerCase();
    } catch (error) {
      throw new Error(`以太坊签名验证失败: ${error.message}`);
    }
  }

  /**
   * AES加密
   */
  static encryptAES(data, key) {
    try {
      const cipher = crypto.createCipher('aes-256-cbc', key);
      let encrypted = cipher.update(JSON.stringify(data), 'utf8', 'hex');
      encrypted += cipher.final('hex');
      return encrypted;
    } catch (error) {
      throw new Error(`AES加密失败: ${error.message}`);
    }
  }

  /**
   * AES解密
   */
  static decryptAES(encryptedData, key) {
    try {
      const decipher = crypto.createDecipher('aes-256-cbc', key);
      let decrypted = decipher.update(encryptedData, 'hex', 'utf8');
      decrypted += decipher.final('utf8');
      return JSON.parse(decrypted);
    } catch (error) {
      throw new Error(`AES解密失败: ${error.message}`);
    }
  }

  /**
   * 生成随机盐值
   */
  static generateSalt(length = 32) {
    return crypto.randomBytes(length).toString('hex');
  }

  /**
   * 生成哈希
   */
  static generateHash(data, algorithm = 'sha256') {
    const dataString = typeof data === 'string' ? data : JSON.stringify(data);
    return crypto.createHash(algorithm).update(dataString).digest('hex');
  }

  /**
   * 生成UUID
   */
  static generateUUID() {
    return require('uuid').v4();
  }

  /**
   * 生成安全随机字符串
   */
  static generateSecureRandom(length = 32) {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let result = '';
    
    for (let i = 0; i < length; i++) {
      const randomIndex = crypto.randomInt(0, chars.length);
      result += chars[randomIndex];
    }
    
    return result;
  }

  /**
   * 生成API密钥对
   */
  static generateApiCredentials() {
    return {
      apiKey: 'pk_' + this.generateSecureRandom(32),
      apiSecret: 'sk_' + this.generateSecureRandom(64),
      generatedAt: new Date().toISOString()
    };
  }
}

module.exports = { CryptoUtils };
