import { defineConfig } from 'vite'

// 相对资源路径也可部署到子目录。
export default defineConfig({ base: './', build: { outDir: 'dist-web', target: 'es2020' } })
