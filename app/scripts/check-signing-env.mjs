const link = process.env.WIN_CSC_LINK || process.env.CSC_LINK;
const password = process.env.WIN_CSC_KEY_PASSWORD || process.env.CSC_KEY_PASSWORD;

if (!link) {
  console.error('缺少 Windows 代码签名证书。');
  console.error('请设置 WIN_CSC_LINK（或 CSC_LINK）指向 .pfx/.p12 文件，或设置为其 base64 内容。');
  console.error('同时设置 WIN_CSC_KEY_PASSWORD（或 CSC_KEY_PASSWORD）。');
  process.exit(1);
}

if (!password) {
  console.warn('未设置证书密码；如果证书没有密码，可以忽略。');
}

console.log('Windows 代码签名证书已配置。');
