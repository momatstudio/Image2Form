<template>
  <section
    class="min-h-screen bg-white text-gray-800 flex flex-col items-center justify-center px-6 py-20"
  >
    <div class="max-w-5xl mx-auto grid md:grid-cols-2 gap-12 items-center" v-show="show">
      <!-- Profile Image -->
      <div class="flex justify-center">
        <img
          src="https://via.placeholder.com/300x300.png?text=Mohau"
          alt="Mohau Matthews Maphalle"
          class="rounded-full w-64 h-64 object-cover shadow-lg transition-transform transform hover:scale-105"
        />
      </div>

      <!-- Bio -->
      <div>
        <h2 class="text-4xl font-bold mb-4">About Me</h2>
        <p class="text-lg mb-4">
          Hi, I’m <span class="font-semibold">Mohau Matthews Maphalle</span>, a freelance developer
          passionate about building clean, functional, and meaningful digital experiences. I
          specialize in developing web and mobile apps that help businesses grow and simplify
          people’s lives.
        </p>

        <p class="text-lg mb-6">
          With a background in Computer Science and hands-on experience with frameworks like
          <span class="text-blue-600 font-medium">Laravel</span>,
          <span class="text-green-600 font-medium">Vue.js</span>, and
          <span class="text-purple-600 font-medium">React Native</span>, I love solving real-world
          problems through code.
        </p>

        <a
          href="#projects"
          class="inline-block bg-blue-600 text-white px-5 py-2 rounded-lg hover:bg-blue-700 transition"
        >
          View My Work
        </a>
      </div>
    </div>
  </section>
</template>

<script setup>
import { ref, onMounted } from 'vue';

const show = ref(false);

onMounted(() => {
  setTimeout(() => {
    show.value = true;
  }, 2000);
});
</script>

<style scoped>
section {
  transition:
    opacity 1s ease,
    transform 1s ease;
}
[v-cloak] {
  display: none;
}
</style>
