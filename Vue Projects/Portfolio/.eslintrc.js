module.exports = {
  extends: [
    'plugin:vue/vue3-recommended',
    'prettier' // disables ESLint rules that conflict with Prettier
  ],
  plugins: ['prettier'],
  rules: {
    'prettier/prettier': 'error'
  }
}