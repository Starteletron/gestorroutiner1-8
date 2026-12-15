import HeroSection from "@/components/home/HeroSection";
import ProblemsSection from "@/components/home/ProblemsSection";
import FeaturesSection from "@/components/home/FeaturesSection";
import AppDemoSection from "@/components/home/AppDemoSection";
import BenefitsSection from "@/components/home/BenefitsSection";
import HowItWorksSection from "@/components/home/HowItWorksSection";
import DifferentialsSection from "@/components/home/DifferentialsSection";

const Index = () => {
  return (
    <div className="bg-white text-slate-900 font-body">
      <HeroSection />
      <ProblemsSection />
      <FeaturesSection />
      <AppDemoSection />
      <BenefitsSection />
      <HowItWorksSection />
      <DifferentialsSection />
    </div>
  );
};

export default Index;
