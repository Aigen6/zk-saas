/**
 * 加密工具类
 * 提供RSA签名、验证等加密功能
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
      
      const privateKeyPem = forge.pki.privateKeyToPem(keypair.privateKey);
      const publicKeyPem = forge.pki.publicKeyToPem(keypair.publicKey);
      
      return {
        privateKey: privateKeyPem,
        publicKey: publicKeyPem,
        keySize
      };
    } catch (error) {
      throw new Error(`RSA密钥对生成失败: ${error.message}`);
    }
  }

  /**
   * 构建签名字符串（与后端保持一致）
   */
  static buildSignatureString(params) {
    // 按字典序排序参数
    const sortedKeys = Object.keys(params).sort();
    const paramPairs = sortedKeys.map(key => {
      const value = params[key];
      // 对象类型需要JSON序列化，避免[object Object]
      const serializedValue = typeof value === 'object' && value !== null 
        ? JSON.stringify(value) 
        : String(value);
      return `${key}=${serializedValue}`;
    });
    return paramPairs.join('&');
  }

  /**
   * 使用RSA私钥签名数据
   */
  static signWithRSA(data, privateKeyPem) {
    try {
      // 构建签名字符串
      const signatureString = typeof data === 'string' ? data : this.buildSignatureString(data);
      
      // 创建签名
      const sign = crypto.createSign('RSA-SHA256');
      sign.update(signatureString, 'utf8');
      
      const signature = sign.sign(privateKeyPem, 'base64');
      return signature;
    } catch (error) {
      throw new Error(`RSA签名失败: ${error.message}`);
    }
  }

  /**
   * 使用RSA公钥验证签名
   */
  static verifyRSASignature(data, signature, publicKeyPem) {
    try {
      // 将数据转换为字符串
      const dataString = typeof data === 'string' ? data : JSON.stringify(data);
      
      // 验证签名
      const verify = crypto.createVerify('RSA-SHA256');
      verify.update(dataString, 'utf8');
      
      return verify.verify(publicKeyPem, signature, 'base64');
    } catch (error) {
      throw new Error(`RSA签名验证失败: ${error.message}`);
    }
  }

  /**
   * 生成随机nonce（包含时间戳和微秒确保唯一性）
   */
  static generateNonce(length = 16) {
    const timestamp = Date.now().toString();
    const microseconds = process.hrtime.bigint().toString().slice(-6);
    const random = crypto.randomBytes(12).toString('hex');
    return `${timestamp}_${microseconds}_${random}`;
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
   * SHA256哈希
   */
  static sha256(data) {
    const hash = crypto.createHash('sha256');
    hash.update(typeof data === 'string' ? data : JSON.stringify(data));
    return hash.digest('hex');
  }

  /**
   * HMAC-SHA256签名
   */
  static hmacSha256(data, secret) {
    const hmac = crypto.createHmac('sha256', secret);
    hmac.update(typeof data === 'string' ? data : JSON.stringify(data));
    return hmac.digest('hex');
  }

  /**
   * AES加密
   */
  static aesEncrypt(text, key) {
    try {
      const algorithm = 'aes-256-cbc';
      const iv = crypto.randomBytes(16);
      
      // 确保key长度为32字节
      const keyBuffer = crypto.createHash('sha256').update(key).digest();
      
      const cipher = crypto.createCipher(algorithm, keyBuffer);
      cipher.setAutoPadding(true);
      
      let encrypted = cipher.update(text, 'utf8', 'hex');
      encrypted += cipher.final('hex');
      
      return {
        encrypted,
        iv: iv.toString('hex')
      };
    } catch (error) {
      throw new Error(`AES加密失败: ${error.message}`);
    }
  }

  /**
   * AES解密
   */
  static aesDecrypt(encryptedData, key, iv) {
    try {
      const algorithm = 'aes-256-cbc';
      
      // 确保key长度为32字节
      const keyBuffer = crypto.createHash('sha256').update(key).digest();
      
      const decipher = crypto.createDecipher(algorithm, keyBuffer);
      decipher.setAutoPadding(true);
      
      let decrypted = decipher.update(encryptedData, 'hex', 'utf8');
      decrypted += decipher.final('utf8');
      
      return decrypted;
    } catch (error) {
      throw new Error(`AES解密失败: ${error.message}`);
    }
  }

  /**
   * Base64编码
   */
  static base64Encode(data) {
    return Buffer.from(data, 'utf8').toString('base64');
  }

  /**
   * Base64解码
   */
  static base64Decode(encodedData) {
    return Buffer.from(encodedData, 'base64').toString('utf8');
  }

  /**
   * URL安全的Base64编码
   */
  static base64UrlEncode(data) {
    return Buffer.from(data, 'utf8')
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=/g, '');
  }

  /**
   * URL安全的Base64解码
   */
  static base64UrlDecode(encodedData) {
    // 补充padding
    let padded = encodedData;
    while (padded.length % 4) {
      padded += '=';
    }
    
    // 替换URL安全字符
    padded = padded.replace(/-/g, '+').replace(/_/g, '/');
    
    return Buffer.from(padded, 'base64').toString('utf8');
  }

  /**
   * 生成JWT token
   */
  static generateJWT(payload, secret, expiresIn = '1h') {
    try {
      const header = {
        alg: 'HS256',
        typ: 'JWT'
      };

      const now = Math.floor(Date.now() / 1000);
      const exp = now + this.parseExpiration(expiresIn);

      const jwtPayload = {
        ...payload,
        iat: now,
        exp: exp
      };

      const encodedHeader = this.base64UrlEncode(JSON.stringify(header));
      const encodedPayload = this.base64UrlEncode(JSON.stringify(jwtPayload));
      
      const signature = this.hmacSha256(`${encodedHeader}.${encodedPayload}`, secret);
      const encodedSignature = this.base64UrlEncode(signature);

      return `${encodedHeader}.${encodedPayload}.${encodedSignature}`;
    } catch (error) {
      throw new Error(`JWT生成失败: ${error.message}`);
    }
  }

  /**
   * 验证JWT token
   */
  static verifyJWT(token, secret) {
    try {
      const parts = token.split('.');
      if (parts.length !== 3) {
        throw new Error('JWT格式无效');
      }

      const [encodedHeader, encodedPayload, encodedSignature] = parts;
      
      // 验证签名
      const expectedSignature = this.hmacSha256(`${encodedHeader}.${encodedPayload}`, secret);
      const expectedEncodedSignature = this.base64UrlEncode(expectedSignature);
      
      if (encodedSignature !== expectedEncodedSignature) {
        throw new Error('JWT签名验证失败');
      }

      // 解码payload
      const payload = JSON.parse(this.base64UrlDecode(encodedPayload));
      
      // 检查过期时间
      if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) {
        throw new Error('JWT已过期');
      }

      return {
        valid: true,
        payload
      };
    } catch (error) {
      return {
        valid: false,
        error: error.message
      };
    }
  }

  /**
   * 解析过期时间字符串
   */
  static parseExpiration(expiresIn) {
    if (typeof expiresIn === 'number') {
      return expiresIn;
    }

    const match = expiresIn.match(/^(\d+)([smhd])$/);
    if (!match) {
      throw new Error('无效的过期时间格式');
    }

    const value = parseInt(match[1]);
    const unit = match[2];

    const multipliers = {
      s: 1,
      m: 60,
      h: 3600,
      d: 86400
    };

    return value * multipliers[unit];
  }

  /**
   * 生成API密钥
   */
  static generateApiKey(prefix = 'ak', length = 32) {
    const randomPart = this.generateSecureRandom(length);
    return `${prefix}_${randomPart}`;
  }

  /**
   * 生成API密钥对
   */
  static generateApiKeyPair(prefix = 'ak') {
    const apiKey = this.generateApiKey(prefix, 32);
    const apiSecret = this.generateSecureRandom(64);
    
    return {
      apiKey,
      apiSecret
    };
  }

  /**
   * 验证以太坊地址格式
   */
  static isValidEthereumAddress(address) {
    return /^0x[a-fA-F0-9]{40}$/.test(address);
  }

  /**
   * 验证以太坊交易哈希格式
   */
  static isValidEthereumTxHash(hash) {
    return /^0x[a-fA-F0-9]{64}$/.test(hash);
  }

  /**
   * 生成以太坊地址校验和
   */
  static toChecksumAddress(address) {
    if (!this.isValidEthereumAddress(address)) {
      throw new Error('无效的以太坊地址');
    }

    const addr = address.toLowerCase().replace('0x', '');
    const hash = this.sha256(addr);
    let checksum = '0x';

    for (let i = 0; i < addr.length; i++) {
      if (parseInt(hash[i], 16) >= 8) {
        checksum += addr[i].toUpperCase();
      } else {
        checksum += addr[i];
      }
    }

    return checksum;
  }

  /**
   * 验证密码强度
   */
  static validatePasswordStrength(password) {
    const minLength = 8;
    const hasUpperCase = /[A-Z]/.test(password);
    const hasLowerCase = /[a-z]/.test(password);
    const hasNumbers = /\d/.test(password);
    const hasSpecialChar = /[!@#$%^&*(),.?":{}|<>]/.test(password);

    const score = [
      password.length >= minLength,
      hasUpperCase,
      hasLowerCase,
      hasNumbers,
      hasSpecialChar
    ].filter(Boolean).length;

    const strength = ['很弱', '弱', '一般', '强', '很强'][Math.min(score - 1, 4)];

    return {
      score,
      strength,
      isValid: score >= 3,
      requirements: {
        minLength: password.length >= minLength,
        hasUpperCase,
        hasLowerCase,
        hasNumbers,
        hasSpecialChar
      }
    };
  }

  /**
   * 安全比较两个字符串（防止时序攻击）
   */
  static secureCompare(a, b) {
    if (a.length !== b.length) {
      return false;
    }

    let result = 0;
    for (let i = 0; i < a.length; i++) {
      result |= a.charCodeAt(i) ^ b.charCodeAt(i);
    }

    return result === 0;
  }

  /**
   * 生成随机UUID
   */
  static generateUUID() {
    return crypto.randomUUID();
  }

  /**
   * 计算文件哈希
   */
  static calculateFileHash(filePath, algorithm = 'sha256') {
    const fs = require('fs');
    const hash = crypto.createHash(algorithm);
    const data = fs.readFileSync(filePath);
    hash.update(data);
    return hash.digest('hex');
  }

  /**
   * 生成二维码数据
   */
  static generateQRCodeData(data, options = {}) {
    return {
      data: typeof data === 'string' ? data : JSON.stringify(data),
      size: options.size || 256,
      errorCorrectionLevel: options.errorCorrectionLevel || 'M',
      type: options.type || 'png',
      margin: options.margin || 4
    };
  }
}

module.exports = { CryptoUtils };
