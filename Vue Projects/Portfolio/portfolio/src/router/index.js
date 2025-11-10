import { createRouter } from 'vue-router';
import Home from '@/views/Home.vue';
import About from '@views/About';
import Projects from '@views/Projects';
import Contact from '@views/Contact';

const routes = [
  { path: '/', component: Home },
  { path: '/about', component: About },
  { path: '/projects', component: Projects },
  { path: '/contact', component: Contact },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
});

export default router;
