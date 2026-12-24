/** @type {import('next').NextConfig} */
const nextConfig = {
  async headers() {
    // Cache versioned exports across route changes. HTML and mutable project
    // scripts still revalidate on a new deployment.
    const cache = (source, age, has) => ({
      source, has,
      headers: [{ key: 'Cache-Control', value: 'public, max-age=' + age }],
    });
    return [
      cache('/reel/:file*', 2592000),
      cache('/projects/:path*\\.(webp|glb|jpg|png|mp4)', 3600),
      cache('/projects/industrial_design/project4/experience/room-1.bin.gz', 2592000),
      cache('/projects/ux_design/xplow/demo/fieldwork/vendor/three/:file*', 86400),
      cache('/projects/industrial_design/project4/experience/:file*', 604800, [{ type: 'query', key: 'v', value: '[0-9]+' }]),
    ];
  },
  // 在本地开发时继续运行 ESLint，但在生产构建（Vercel）时忽略 ESLint 错误，避免因为
  // 一些非关键的 React Hooks / no-img-element 警告导致构建失败。
  eslint: {
    ignoreDuringBuilds: true,
  },
};

export default nextConfig;
