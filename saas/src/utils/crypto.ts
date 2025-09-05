/**
 * 加密工具类
 * 参考现有系统的加密实现
 */
import crypto from 'crypto';
import CryptoJS from 'crypto-js';
import forge from 'node-forge';
import fs from 'fs';
import path from 'path';
import { createLogger } from './logger';

const logger = createLogger('CryptoUtils');

export class CryptoUtils {
  private static systemPrivateKey: string | null = null;
  private static systemPublicKey: string | null = null;

  /**
   * 加载系统RSA密钥对
   */
  static loadSystemKeys(privateKeyPath: string, publicKeyPath: string) {
    try {
      if (fs.existsSync(privateKeyPath)) {
        this.systemPrivateKey = fs.readFileSync(privateKeyPath, 'utf8');
      }
      
      if (fs.existsSync(publicKeyPath)) {
        this.systemPublicKey = fs.readFileSync(publicKeyPath, 'utf8');
      }
      
      logger.info('系统RSA密钥对加载成功');
    } catch (error) {
      logger.error('加载系统RSA密钥对失败:', error);
    }
  }

  /**
   * 生成RSA密钥对
   */
  static generateRSAKeyPair(): { privateKey: string; publicKey: string } {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: {
        type: 'spki',
        format: 'pem'
      },
      privateKeyEncoding: {
        type: 'pkcs8',
        format: 'pem'
      }
    });

    return { privateKey, publicKey };
  }

  /**
   * RSA签名
   */
  static signWithRSA(data: string, privateKey: string): string {
    try {
      const sign = crypto.createSign('RSA-SHA256');
      sign.update(data, 'utf8');
      return sign.sign(privateKey, 'base64');
    } catch (error) {
      logger.error('RSA签名失败:', error);
      throw new Error('RSA签名失败');
    }
  }

  /**
   * RSA验签
   */
  static verifyRSASignature(data: string, signature: string, publicKey: string): boolean {
    try {
      // 如果公钥不包含PEM头尾，添加它们
      let formattedPublicKey = publicKey;
      if (!publicKey.includes('-----BEGIN PUBLIC KEY-----')) {
        formattedPublicKey = `-----BEGIN PUBLIC KEY-----\n${publicKey}\n-----END PUBLIC KEY-----`;
      }
      
      logger.debug('RSA验签调试信息:', {
        dataLength: data.length,
        signatureLength: signature.length,
        publicKeyLength: formattedPublicKey.length,
        dataPreview: data.substring(0, 100),
        signaturePreview: signature.substring(0, 50)
      });
      
      const verify = crypto.createVerify('RSA-SHA256');
      verify.update(data, 'utf8');
      const result = verify.verify(formattedPublicKey, signature, 'base64');
      
      logger.debug('RSA验签结果:', result);
      return result;
    } catch (error) {
      logger.error('RSA验签失败:', error);
      return false;
    }
  }

  /**
   * 使用系统私钥签名
   */
  static signWithSystemKey(data: string): string {
    if (!this.systemPrivateKey) {
      throw new Error('系统私钥未加载');
    }
    return this.signWithRSA(data, this.systemPrivateKey);
  }

  /**
   * 使用系统公钥验签
   */
  static verifyWithSystemKey(data: string, signature: string): boolean {
    if (!this.systemPublicKey) {
      throw new Error('系统公钥未加载');
    }
    return this.verifyRSASignature(data, signature, this.systemPublicKey);
  }

  /**
   * AES-256-CBC加密
   */
  static encryptAES(data: string, key: string): string {
    try {
      // 生成16字节随机IV
      const iv = crypto.randomBytes(16);
      
      // 使用key的SHA256哈希作为加密密钥
      const keyHash = crypto.createHash('sha256').update(key).digest();
      
      // AES加密
      const cipher = crypto.createCipheriv('aes-256-cbc', keyHash, iv);
      cipher.setAutoPadding(true);
      
      let encrypted = cipher.update(data, 'utf8');
      encrypted = Buffer.concat([encrypted, cipher.final()]);
      
      // 返回格式：Base64(IV):Base64(EncryptedData)
      return `${iv.toString('base64')}:${encrypted.toString('base64')}`;
    } catch (error) {
      logger.error('AES加密失败:', error);
      throw new Error('AES加密失败');
    }
  }

  /**
   * AES-256-CBC解密
   */
  static decryptAES(encryptedData: string, key: string): string {
    try {
      const [ivB64, encryptedB64] = encryptedData.split(':');
      const iv = Buffer.from(ivB64, 'base64');
      const encrypted = Buffer.from(encryptedB64, 'base64');
      
      // 使用key的SHA256哈希作为解密密钥
      const keyHash = crypto.createHash('sha256').update(key).digest();
      
      // AES解密
      const decipher = crypto.createDecipheriv('aes-256-cbc', keyHash, iv);
      let decrypted = decipher.update(encrypted);
      decrypted = Buffer.concat([decrypted, decipher.final()]);
      
      return decrypted.toString('utf8');
    } catch (error) {
      logger.error('AES解密失败:', error);
      throw new Error('AES解密失败');
    }
  }

  /**
   * 生成随机nonce
   */
  static generateNonce(length: number = 16): string {
    return crypto.randomBytes(length).toString('hex');
  }

  /**
   * 生成API密钥
   */
  static generateApiKey(): string {
    return 'ak_' + crypto.randomBytes(32).toString('hex');
  }

  /**
   * 生成API密钥
   */
  static generateApiSecret(): string {
    return 'as_' + crypto.randomBytes(32).toString('hex');
  }

  /**
   * 哈希密码
   */
  static hashPassword(password: string): string {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.pbkdf2Sync(password, salt, 10000, 64, 'sha512').toString('hex');
    return `${salt}:${hash}`;
  }

  /**
   * 验证密码
   */
  static verifyPassword(password: string, hashedPassword: string): boolean {
    const [salt, hash] = hashedPassword.split(':');
    const verifyHash = crypto.pbkdf2Sync(password, salt, 10000, 64, 'sha512').toString('hex');
    return hash === verifyHash;
  }

  /**
   * 构建签名字符串
   */
  static buildSignatureString(params: Record<string, any>): string {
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
   * 验证时间戳是否在有效范围内
   */
  static isTimestampValid(timestamp: string, windowMinutes: number = 5): boolean {
    const now = Date.now();
    const requestTime = parseInt(timestamp, 10);
    const timeDiff = Math.abs(now - requestTime);
    const windowMs = windowMinutes * 60 * 1000;
    
    return timeDiff <= windowMs;
  }

  /**
   * 生成UUID v7 (时间排序)
   */
  static generateUUIDv7(): string {
    const timestamp = Date.now();
    const randomBytes = crypto.randomBytes(10);
    
    // UUID v7 格式：xxxxxxxx-xxxx-7xxx-xxxx-xxxxxxxxxxxx
    const hex = timestamp.toString(16).padStart(12, '0') + randomBytes.toString('hex');
    
    return [
      hex.slice(0, 8),
      hex.slice(8, 12),
      '7' + hex.slice(13, 16),
      ((parseInt(hex.slice(16, 18), 16) & 0x3f) | 0x80).toString(16) + hex.slice(18, 20),
      hex.slice(20, 32)
    ].join('-');
  }

  /**
   * 加密敏感数据（用于数据库存储）
   */
  static encryptSensitiveData(data: string, key: string): string {
    return this.encryptAES(data, key);
  }

  /**
   * 解密敏感数据
   */
  static decryptSensitiveData(encryptedData: string, key: string): string {
    return this.decryptAES(encryptedData, key);
  }

  /**
   * 从文件读取公钥
   */
  static async readPublicKeyFromFile(filePath: string): Promise<string | null> {
    try {
      if (!fs.existsSync(filePath)) {
        logger.warn(`公钥文件不存在: ${filePath}`);
        return null;
      }
      
      const publicKey = fs.readFileSync(filePath, 'utf8');
      logger.info(`成功读取公钥文件: ${filePath}`);
      return publicKey;
    } catch (error) {
      logger.error(`读取公钥文件失败: ${filePath}`, error);
      return null;
    }
  }

  /**
   * 从文件读取私钥
   */
  static async readPrivateKeyFromFile(filePath: string): Promise<string | null> {
    try {
      if (!fs.existsSync(filePath)) {
        logger.warn(`私钥文件不存在: ${filePath}`);
        return null;
      }
      
      const privateKey = fs.readFileSync(filePath, 'utf8');
      logger.info(`成功读取私钥文件: ${filePath}`);
      return privateKey;
    } catch (error) {
      logger.error(`读取私钥文件失败: ${filePath}`, error);
      return null;
    }
  }

  /**
   * 保存密钥到文件
   */
  static async saveKeyToFile(keyContent: string, filePath: string): Promise<boolean> {
    try {
      // 确保目录存在
      const dir = path.dirname(filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      
      fs.writeFileSync(filePath, keyContent, { mode: 0o600 }); // 只有所有者可读写
      logger.info(`密钥文件保存成功: ${filePath}`);
      return true;
    } catch (error) {
      logger.error(`保存密钥文件失败: ${filePath}`, error);
      return false;
    }
  }
}

