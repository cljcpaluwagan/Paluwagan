export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  // status pills are built as `p-${status}` at runtime, so Tailwind can't see them: keep them
  safelist: [{ pattern: /^p-(pending|ongoing|preparing|packing|delivery|delivered|cancelled|gold|red|green)$/ }],
  theme: {
    extend: {
      // NOTE: token names are historical. `gold` is now the brand ORANGE and `ink` the warm dark chocolate.
      colors: { gold: { DEFAULT: '#E96916', 2: '#FFC27A', dark: '#B94D0B' }, ink: { DEFAULT: '#4B260F', 2: '#60320F', 3: '#713914' }, ember: '#E96916' },
      fontFamily: { display: ['"Playfair Display"', 'Georgia', 'serif'], sans: ['"DM Sans"', 'system-ui', 'Roboto', 'sans-serif'] },
    },
  },
  plugins: [],
};
