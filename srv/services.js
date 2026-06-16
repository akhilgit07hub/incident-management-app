const cds = require('@sap/cds');

class ProcessorService extends cds.ApplicationService {
    async init() {
        // Connect to external services properly
        this.S4bupa = await cds.connect.to("API_BUSINESS_PARTNER");
        this.remoteService = this.S4bupa; 

        // Register event handlers
        this.before(["CREATE", "UPDATE"], "Incidents", (req) => 
            this.changeUrgencyDueToSubject(req.data)
        );

        this.before("UPDATE", "Incidents", (req) => this.onUpdate(req));

        // Custom handler for reading Customers from the external system
        this.on('READ', 'Customers', (req) => this.onCustomerRead(req));
        
        this.on(['CREATE', 'UPDATE'], "Incidents", (req, next) => this.onCustomerCache(req, next));

        return super.init();
    }

    changeUrgencyDueToSubject(data) {
        if (data && data.title?.toLowerCase().includes("urgent")) {
            data.urgency_code = "H";
        }
    }

    async onUpdate(req) {
        // Standard placeholder
    }

    async onCustomerRead(req) {
        const top = req.query?.SELECT?.limit?.rows?.val || 100;
        const skip = req.query?.SELECT?.limit?.offset?.val || 0;

        if (!this.remoteService?.entities) return [];
        const { A_BusinessPartner } = this.remoteService.entities;

        try {
            // Read from mock files using standard SAP S/4HANA OData V2 field names
            let result = await this.S4bupa.run(
                SELECT.from(A_BusinessPartner, bp => {
                    bp.BusinessPartner;
                    bp.BusinessPartnerFullName;
                    bp.to_BusinessPartnerAddress(address => {
                        address.to_EmailAddress(emails => {
                            emails.EmailAddress;
                        });
                    });
                }).limit(top, skip)
            );

            if (result) {
                const asArray = Array.isArray(result) ? result : [result];
                // Properly map external SAP properties to your local Customers projection schema
                result = asArray.map((bp) => ({
                    ID: bp.BusinessPartner,
                    name: bp.BusinessPartnerFullName || "",
                    email: bp.to_BusinessPartnerAddress?.[0]?.to_EmailAddress?.[0]?.EmailAddress || null
                }));
                result.$count = result.length;
            } else {
                result = [];
                result.$count = 0;
            }

            return result;
        } catch (error) {
            console.error("Error fetching from Business Partner service:", error);
            return req.reject(500, "Failed to read external customer data.");
        }
    }

    async onCustomerCache(req, next) {
        const { Customers } = this.entities;
        const newCustomerId = req.data?.customer_ID;
        const result = await next(); 

        if (!this.remoteService?.entities) return result;
        const { A_BusinessPartner } = this.remoteService.entities;

        if (newCustomerId && newCustomerId !== "") {
            try {
                const customer = await this.S4bupa.run(
                    SELECT.one(A_BusinessPartner, bp => {
                        bp.BusinessPartner;
                        bp.to_BusinessPartnerAddress(address => {
                            address.to_EmailAddress(emails => {
                                emails.EmailAddress;
                            });
                            address.to_MobilePhoneNumber(phone => {
                                phone.PhoneNumber;
                            });
                        });
                    }).where({ BusinessPartner: newCustomerId })
                );

                if (customer) {
                    const localCacheEntry = {
                        ID: customer.BusinessPartner,
                        email: customer.to_BusinessPartnerAddress?.[0]?.to_EmailAddress?.[0]?.EmailAddress || null,
                        phone: customer.to_BusinessPartnerAddress?.[0]?.to_MobilePhoneNumber?.[0]?.PhoneNumber || null
                    };
                    
                    await UPSERT.into(Customers).entries(localCacheEntry);
                }
            } catch (error) {
                console.error("Error executing cache synchronization:", error);
            }
        }

        return result;
    }
}

module.exports = ProcessorService;