import Image from "next/image";
import chooseMeal from "@/public/images/step-1.webp";
import pickupDetails from "@/public/images/step-2.webp";
import careForFood from "@/public/images/step-3.webp";

const steps = [
  { image: chooseMeal, title: "Выберите по вкусу", text: "Найдите блюдо или заведение. Подберите категорию, район и удобную цену.", alt: "Кудрявый парень в голубом свитшоте выбирает еду в телефоне" },
  { image: pickupDetails, title: "Проверьте детали", text: "Откройте предложение: там время самовывоза, адрес, состав и правила выдачи.", alt: "Пекарь с пакетом еды у прилавка" },
  { image: careForFood, title: "Сохраните любимое", text: "Нажмите на сердечко, чтобы вернуться к блюду. Избранное останется в этом браузере.", alt: "Парень сохраняет любимую еду в телефоне" },
];

export default function HowItWorks() {
  return <section className="how-section page-container" id="how-it-works" aria-labelledby="how-title"><div className="section-heading"><h2 id="how-title" tabIndex={-1}>Как работает DamTap?</h2><p className="section-description">Попробуйте выбрать еду в демо-каталоге. Заказ и бронирование пока недоступны.</p></div><ol className="steps">{steps.map((step, index) => <li className="step" key={step.title}><div className="step-visual"><Image className="step-art" src={step.image} alt={step.alt} fill sizes="(max-width: 767px) calc(100vw - 32px), (max-width: 1247px) 32vw, 384px" /><span className="step-number" aria-hidden="true">{index + 1}</span></div><div className="step-copy"><h3>{step.title}</h3><p>{step.text}</p></div></li>)}</ol></section>;
}
