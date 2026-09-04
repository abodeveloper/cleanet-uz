import { useNavigate } from 'react-router-dom';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { ArrowLeft, UserPlus } from 'lucide-react';
import {
  createCustomerSchema,
  useCreateCustomer,
  DEFAULT_CUSTOMER_FORM_VALUES,
  type CreateCustomerFormData,
} from '@/modules/customers';
import { CustomerFormFields } from '@/components/customers/CustomerFormFields';
import { PageHeader } from '@/components/common';
import { Form } from '@/components/ui/form';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useTranslation } from '@/i18n';

export function CreateCustomerPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const createCustomer = useCreateCustomer();

  const form = useForm<CreateCustomerFormData>({
    resolver: zodResolver(createCustomerSchema),
    defaultValues: DEFAULT_CUSTOMER_FORM_VALUES,
  });

  const handleCreate = async (data: CreateCustomerFormData) => {
    const customer = await createCustomer.mutateAsync(data);
    navigate(`/customers/${customer.id}`);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title={t('customers.actions.new')}
        description={t('customers.createDialog.description')}
        icon={UserPlus}
        action={
          <Button variant="outline" onClick={() => navigate('/customers')}>
            <ArrowLeft size={16} />
            {t('common.actions.back')}
          </Button>
        }
      />

      <Form {...form}>
        <form onSubmit={form.handleSubmit(handleCreate)} className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>{t('customers.actions.new')}</CardTitle>
              <CardDescription>{t('customers.createDialog.description')}</CardDescription>
            </CardHeader>
            <CardContent>
              <CustomerFormFields />
            </CardContent>
          </Card>

          <div className="flex flex-col-reverse gap-3 sm:flex-row">
            <Button
              type="button"
              variant="outline"
              className="sm:flex-1"
              onClick={() => navigate('/customers')}
            >
              {t('common.actions.cancel')}
            </Button>
            <Button type="submit" disabled={createCustomer.isPending} className="sm:flex-1">
              {createCustomer.isPending ? t('common.actions.creating') : t('common.actions.create')}
            </Button>
          </div>
        </form>
      </Form>
    </div>
  );
}
