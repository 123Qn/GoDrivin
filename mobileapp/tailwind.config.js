module.exports = {
  content: ["./app/**/*.{js,jsx,ts,tsx}", "./components/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      fontFamily: {
        gothic: ['CenturyGothic'],
        'gothic-bold': ['CenturyGothic-Bold'],
      },
    },
  },
  plugins: [],
}