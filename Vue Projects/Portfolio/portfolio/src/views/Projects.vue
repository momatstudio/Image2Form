<template>
  <section class="">
    <h2>My Projects</h2>
    <ProductCard v-for="(project, index) in projects" :key="index" :project="project" />
  </section>
</template>

<script setup>
import ProductCard from '@/components/ProductCard.vue';

const projects = [
  {
    title: 'Furniture Management App',
    description:
      'A mobile app that tracks furniture orders, payments, and client balances with charts and notifications.',
    image: 'https://via.placeholder.com/400x250.png?text=Furniture+App',
    link: '#',
  },
  {
    title: 'Health & Wellness DBMS',
    description:
      'A dashboard built with Laravel and Filament to manage training and funding applications.',
    image: 'https://via.placeholder.com/400x250.png?text=DBMS',
    link: '#',
  },
  {
    title: 'E-Commerce Store',
    description:
      'A Next.js-based fashion store integrated with WooCommerce and PayFast for payments.',
    image: 'https://via.placeholder.com/400x250.png?text=E-Commerce',
    link: '#',
  },
];
</script>
