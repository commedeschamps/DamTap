import Image from "next/image";
import chooseMeal from "@/public/images/mascot-discover.webp";
import pickupDetails from "@/public/images/mascot-details.webp";
import careForFood from "@/public/images/mascot-favorites.webp";

const steps = [
  { image: chooseMeal, title: "Выберите по вкусу", text: "Найдите блюдо или заведение. Подберите категорию, район и удобную цену.", alt: "Парень в зелёном худи выбирает еду на смартфоне на набережной Астаны" },
  { image: pickupDetails, title: "Проверьте детали", text: "Откройте предложение: там время самовывоза, адрес, состав и правила выдачи.", alt: "Парень в зелёном худи проверяет время самовывоза и место выдачи на смартфоне" },
  { image: careForFood, title: "Сохраните любимое", text: "Нажмите на сердечко, чтобы вернуться к блюду. Избранное останется в этом браузере.", alt: "Парень в зелёном худи нажимает сердечко на смартфоне, сохраняя блюдо в избранное" },
];

export default function HowItWorks() {
  return <section className="how-section page-container" id="how-it-works" aria-labelledby="how-title"><div className="section-heading"><h2 id="how-title" tabIndex={-1}>Как работает DamTap?</h2><p className="section-description">Попробуйте выбрать еду в демо-каталоге. Заказ и бронирование пока недоступны.</p></div><ol className="steps">{steps.map((step, index) => <li className="step" key={step.title}><div className="step-visual"><Image className="step-art" src={step.image} alt={step.alt} fill placeholder="blur" sizes="(max-width: 767px) 112px, (max-width: 1247px) calc((100vw - 112px) / 3), 379px" /><span className="step-number" aria-hidden="true">{index + 1}</span></div><div className="step-copy"><h3>{step.title}</h3><p>{step.text}</p></div></li>)}</ol></section>;
}
