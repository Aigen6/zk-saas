const logger = require('./logger');

class ERC20Utils {
  constructor() {
    // ERC20标准方法签名
    this.methodSignatures = {
      // balanceOf(address)
      '0x70a08231': 'balanceOf',
      // allowance(address,address)  
      '0xdd62ed3e': 'allowance',
      // transfer(address,uint256)
      '0xa9059cbb': 'transfer',
      // transferFrom(address,address,uint256)
      '0x23b872dd': 'transferFrom',
      // approve(address,uint256)
      '0x095ea7b3': 'approve',
      // name()
      '0x06fdde03': 'name',
      // symbol()
      '0x95d89b41': 'symbol',
      // decimals()
      '0x313ce567': 'decimals',
      // totalSupply()
      '0x18160ddd': 'totalSupply'
    };
  }

  // 解析合约调用数据
  parseCallData(data) {
    if (!data || data.length < 10) {
      return null;
    }

    const methodId = data.slice(0, 10);
    const methodName = this.methodSignatures[methodId];
    
    if (!methodName) {
      return null;
    }

    const params = data.slice(10);
    
    switch (methodName) {
      case 'balanceOf':
        return this.parseBalanceOf(params);
      case 'allowance':
        return this.parseAllowance(params);
      case 'transfer':
        return this.parseTransfer(params);
      case 'transferFrom':
        return this.parseTransferFrom(params);
      case 'approve':
        return this.parseApprove(params);
      case 'name':
      case 'symbol':
      case 'decimals':
      case 'totalSupply':
        return { method: methodName, params: [] };
      default:
        return null;
    }
  }

  // 解析balanceOf调用
  parseBalanceOf(params) {
    if (params.length !== 64) {
      return null;
    }

    const address = '0x' + params.slice(24, 64);
    return {
      method: 'balanceOf',
      params: [address.toLowerCase()]
    };
  }

  // 解析allowance调用
  parseAllowance(params) {
    if (params.length !== 128) {
      return null;
    }

    const owner = '0x' + params.slice(24, 64);
    const spender = '0x' + params.slice(88, 128);
    
    return {
      method: 'allowance',
      params: [owner.toLowerCase(), spender.toLowerCase()]
    };
  }

  // 解析transfer调用
  parseTransfer(params) {
    if (params.length !== 128) {
      return null;
    }

    const to = '0x' + params.slice(24, 64);
    const amount = '0x' + params.slice(64, 128);
    
    return {
      method: 'transfer',
      params: [to.toLowerCase(), amount]
    };
  }

  // 解析transferFrom调用
  parseTransferFrom(params) {
    if (params.length !== 192) {
      return null;
    }

    const from = '0x' + params.slice(24, 64);
    const to = '0x' + params.slice(88, 128);
    const amount = '0x' + params.slice(128, 192);
    
    return {
      method: 'transferFrom',
      params: [from.toLowerCase(), to.toLowerCase(), amount]
    };
  }

  // 解析approve调用
  parseApprove(params) {
    if (params.length !== 128) {
      return null;
    }

    const spender = '0x' + params.slice(24, 64);
    const amount = '0x' + params.slice(64, 128);
    
    return {
      method: 'approve',
      params: [spender.toLowerCase(), amount]
    };
  }

  // 编码返回值
  encodeReturnValue(value) {
    if (typeof value === 'string') {
      // 如果是十六进制字符串，确保是64位
      if (value.startsWith('0x')) {
        const hexValue = value.slice(2); // 移除0x前缀
        return '0x' + hexValue.padStart(64, '0'); // 确保64位
      }
      // 如果是普通字符串，转换为hex
      return '0x' + Buffer.from(value, 'utf8').toString('hex').padStart(64, '0');
    }
    
    if (typeof value === 'number') {
      return '0x' + value.toString(16).padStart(64, '0');
    }
    
    if (typeof value === 'boolean') {
      return value ? '0x0000000000000000000000000000000000000000000000000000000000000001' : 
                     '0x0000000000000000000000000000000000000000000000000000000000000000';
    }
    
    return '0x0000000000000000000000000000000000000000000000000000000000000000';
  }

  // 编码字符串返回值（用于name和symbol）
  encodeStringReturnValue(str) {
    const hex = Buffer.from(str, 'utf8').toString('hex');
    const length = str.length.toString(16).padStart(64, '0');
    const data = hex.padEnd(Math.ceil(hex.length / 64) * 64, '0');
    
    return '0x' + 
           '0000000000000000000000000000000000000000000000000000000000000020' + // offset
           length + // length
           data;    // data
  }

  // 验证地址格式
  isValidAddress(address) {
    return /^0x[a-fA-F0-9]{40}$/.test(address);
  }

  // 格式化地址（转为小写）
  formatAddress(address) {
    if (!this.isValidAddress(address)) {
      return null;
    }
    return address.toLowerCase();
  }

  // 解析十六进制数值
  parseHexValue(hex) {
    if (!hex || !hex.startsWith('0x')) {
      return BigInt(0);
    }
    try {
      return BigInt(hex);
    } catch (error) {
      logger.warn('解析十六进制数值失败', { hex, error: error.message });
      return BigInt(0);
    }
  }

  // 格式化数值为十六进制
  formatHexValue(value) {
    if (typeof value === 'string' && value.startsWith('0x')) {
      return value;
    }
    
    try {
      const bigIntValue = typeof value === 'bigint' ? value : BigInt(value);
      return '0x' + bigIntValue.toString(16);
    } catch (error) {
      logger.warn('格式化十六进制数值失败', { value, error: error.message });
      return '0x0';
    }
  }

  // 检查是否是ERC20合约调用
  isERC20Call(to, data) {
    if (!this.isValidAddress(to) || !data || data.length < 10) {
      return false;
    }

    const methodId = data.slice(0, 10);
    return this.methodSignatures.hasOwnProperty(methodId);
  }

  // 获取方法名称
  getMethodName(data) {
    if (!data || data.length < 10) {
      return null;
    }

    const methodId = data.slice(0, 10);
    return this.methodSignatures[methodId] || null;
  }
}

module.exports = ERC20Utils;
