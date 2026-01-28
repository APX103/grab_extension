// scripts/create-icons.js
// 创建简单的占位符图标

const fs = require('fs');
const path = require('path');

// 简单的 1x1 绿色 PNG（base64）
// 这是一个最小化的有效 PNG 文件
const createSimplePNG = (size) => {
  // PNG 文件头
  const PNG_HEADER = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
  
  // 使用 canvas 或简单颜色块
  // 这里创建一个简化版本 - 实际使用时建议替换为真实图标
  
  // 简单的绿色 PNG（1x1 像素扩展）
  const pngData = {
    16: 'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAH0lEQVQ4T2Nk+M/wnwEPYBzVMBoGI2IYjAYCPgMBAD0YBRED6pEAAAAAAElFTkSuQmCC',
    48: 'iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAYAAABXAvmHAAAARUlEQVRoge3OMQEAAAjDMOZf9GAMEOhN5TG/A0BrawMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD4ZQO+AAGfEg4hAAAAAElFTkSuQmCC',
    128: 'iVBORw0KGgoAAAANSUhEUgAAAIAAAACACAYAAADDPmHLAAAAX0lEQVR4nO3BMQEAAADCoPVP7WsIoAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACA1wD9+AABPdYPkAAAAABJRU5ErkJggg=='
  };
  
  return Buffer.from(pngData[size] || pngData[16], 'base64');
};

// 创建图标目录
const iconsDir = path.join(__dirname, '..', 'icons');
if (!fs.existsSync(iconsDir)) {
  fs.mkdirSync(iconsDir, { recursive: true });
}

// 创建各尺寸图标
const sizes = [16, 48, 128];

sizes.forEach(size => {
  const filename = path.join(iconsDir, `icon${size}.png`);
  const pngBuffer = createSimplePNG(size);
  fs.writeFileSync(filename, pngBuffer);
  console.log(`✅ Created ${filename}`);
});

console.log('\n图标创建完成！');
console.log('提示：这些是占位符图标，建议替换为正式设计的图标。');
