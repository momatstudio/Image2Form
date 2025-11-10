<template>
  <div class="bg-white shadow-lg rounded-2xl overflow-hidden transition transform hover:scale-105">
    <img :src="project.image" :alt="project.title" class="w-full h-48 object-cover" />
    <div class="p-6">
      <h3 class="text-2xl font-semibold mb-2">{{ project.title }}</h3>
      <p class="">{{ project.description }}</p>
      <a :href="project.link" target="_black" class=""> View Project </a>
    </div>
  </div>
</template>

<script setup>
defineProps({
  project: {
    type: Object,
    required: true,
  },
});
</script>
