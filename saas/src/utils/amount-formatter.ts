/**
 * 统一的金额格式化工具
 * 遵循编程规则：功能实现唯一性强制原则
 */

const { ethers } = require('ethers');

/**
 * Token小数位配置
 */
const TOKEN_DECIMALS: Record<string, number> = {
  'TUSDT': 6,
  'USDT': 6,
  'ETH': 18,
  'BNB': 18,
  // 可扩展其他token
};

/**
 * 获取Token的小数位数
 */
export function getTokenDecimals(tokenSymbol: string): number {
  return TOKEN_DECIMALS[tokenSymbol.toUpperCase()] || 18; // 默认18位小数
}

/**
 * 将wei格式金额转换为人类可读格式（显示用）
 * @param amountStr wei格式的金额字符串
 * @param decimals 小数位数，默认18位
 * @returns 人类可读的金额字符串
 */
export function formatAmountForDisplay(amountStr: string, decimals: number = 18): string {
  try {
    const amount = BigInt(amountStr);
    const divisor = BigInt(10 ** decimals);
    const integerPart = amount / divisor;
    const decimalPart = amount % divisor;
    
    if (decimalPart === 0n) {
      return integerPart.toString();
    } else {
      const decimalStr = decimalPart.toString().padStart(decimals, '0').replace(/0+$/, '');
      return `${integerPart}.${decimalStr}`;
    }
  } catch (error) {
    console.error('金额格式化失败:', error);
    return amountStr;
  }
}

/**
 * 将wei格式金额转换为指定Token的人类可读格式
 * @param amountStr wei格式的金额字符串
 * @param tokenSymbol Token符号
 * @returns 人类可读的金额字符串
 */
export function formatAmountByToken(amountStr: string, tokenSymbol: string): string {
  const decimals = getTokenDecimals(tokenSymbol);
  return formatAmountForDisplay(amountStr, decimals);
}

/**
 * 将18位小数wei金额转换为ethers.js可接受的格式（SDK调用用）
 * @param amountStr 18位小数wei格式的金额字符串
 * @returns ethers.js formatUnits结果
 */
export function formatAmountForSDK(amountStr: string): string {
  try {
    // 统一按18位小数格式化为人类可读格式，让SDK根据token配置自动处理
    return ethers.formatUnits(amountStr, 18);
  } catch (error) {
    console.error('SDK金额格式化失败:', error);
    return '0';
  }
}

/**
 * 解析人类可读金额为wei格式
 * @param amountStr 人类可读的金额字符串
 * @param decimals 小数位数
 * @returns wei格式的金额字符串
 */
export function parseAmountToWei(amountStr: string, decimals: number = 18): string {
  try {
    return ethers.parseUnits(amountStr, decimals).toString();
  } catch (error) {
    console.error('金额解析失败:', error);
    return '0';
  }
}



