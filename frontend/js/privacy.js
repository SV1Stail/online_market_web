import { mountPage } from "./layout.js";

const shell = mountPage({});
const article = document.getElementById("policy");
if (article) shell.main.append(article);
