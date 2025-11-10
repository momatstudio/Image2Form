<script setup>
import Navbar from './components/Navbar.vue';
import About from './views/About.vue';
import Projects from './views/Projects.vue';
</script>

<template>
  <div id="app">
    <Navbar />
    <Projects />
    <About />
    <router-view />
  </div>
</template>

<style scoped>
body {
  margin: 0;
  font-family: 'Poppins', san-serif;
}
</style>
