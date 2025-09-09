/**
 * SaaS服务ABI配置
 */
import * as fs from 'fs';
import * as path from 'path';
import config, { ABIConfig } from './index';

/**
 * ABI文件加载器 - SaaS版本
 */
export class ABILoader {
  private abiDirectory: string;
  private abiMapping: Record<string, string>;

  constructor(abiConfig?: ABIConfig) {
    // 如果没有提供配置，使用统一配置系统
    const finalConfig = abiConfig || config.abi;

    this.abiDirectory = path.resolve(__dirname, finalConfig.local_abi_directory);
    this.abiMapping = finalConfig.abi_mapping || {};
    console.log(`📁 SaaS ABI加载器初始化: ${this.abiDirectory}`);
  }

  loadABI(contractName: string): any[] {
    try {
      // 检查是否有特定的文件名映射
      const fileName = this.abiMapping[contractName.toLowerCase()] || 
                      `${contractName}/${contractName}.json`;
      const abiPath = path.join(this.abiDirectory, fileName);

      if (!fs.existsSync(abiPath)) {
        throw new Error(`ABI file not found: ${abiPath}`);
      }

      const abiData = JSON.parse(fs.readFileSync(abiPath, 'utf8'));
      // Hardhat artifacts格式，提取abi字段
      const abi = abiData.abi || abiData;
      console.log(`✅ 成功加载SaaS ABI: ${contractName} -> ${fileName}`);
      return abi;
    } catch (error) {
      console.error(`❌ 加载SaaS ABI失败 ${contractName}:`, (error as Error).message);
      throw error;
    }
  }

  // 获取函数签名数组（用于向后兼容）
  getFunctionSignatures(contractName: string): string[] {
    const abi = this.loadABI(contractName);
    return abi
      .filter(item => item.type === 'function')
      .map(func => {
        const inputs = func.inputs.map((input: any) => input.type).join(',');
        return `function ${func.name}(${inputs})${func.stateMutability !== 'nonpayable' ? ' ' + func.stateMutability : ''}`;
      });
  }
}

// 创建默认的ABI加载器实例 (使用统一配置系统)
export const abiLoader = new ABILoader();
