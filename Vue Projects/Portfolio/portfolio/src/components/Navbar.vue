<template>
  <nav class="navbar">
    <h2 class="logo">Mohau</h2>
    <ul>
      <li><router-link to="/">Home</router-link></li>
      <li><router-link to="/about">About</router-link></li>
      <li><router-link to="/projects">Projects</router-link></li>
      <li><router-link to="/contact">Contact</router-link></li>
    </ul>
  </nav>
</template>

<style scoped>
.navbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 15px 40px;
  background-color: #222;
  color: white;
}
ul {
  display: flex;
  list-style: none;
  gap: 20px;
}
a.router-link-active {
  border-bottom: 2px solid #00d4ff;
}
</style>
