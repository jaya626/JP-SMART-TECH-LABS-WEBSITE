import { useState } from "react";
import {
  Heart,
  ShoppingCart,
  Trash2,
  Package,
  ArrowRight
} from "lucide-react";

const initialWishlist = [
  {
    id: 1,
    name: "PLA Filament - 1.75mm",
    category: "3D Printing Materials",
    price: 850,
    oldPrice: 1000,
    stock: true,
    image: "https://images.unsplash.com/photo-1614036634955-ae5e4f7adf90?w=500"
  },
  {
    id: 2,
    name: "PETG Filament - 1.75mm",
    category: "3D Printing Materials",
    price: 1200,
    oldPrice: 1400,
    stock: true,
    image: "https://images.unsplash.com/photo-1635776062043-223faf322554?w=500"
  },
  {
    id: 3,
    name: "Custom 3D Printed Model",
    category: "3D Printed Products",
    price: 2500,
    oldPrice: 3000,
    stock: true,
    image: "https://images.unsplash.com/photo-1631556097152-c39479bbff0c?w=500"
  },
  {
    id: 4,
    name: "TPU Flexible Filament",
    category: "3D Printing Materials",
    price: 1500,
    oldPrice: 1700,
    stock: false,
    image: "https://images.unsplash.com/photo-1581092160562-40aa08e78837?w=500"
  }
];

const WishlistSection = () => {
  const [wishlist, setWishlist] = useState(initialWishlist);

  const removeProduct = (id) => {
    setWishlist(previous =>
      previous.filter(product => product.id !== id)
    );
  };

  const addToCart = (product) => {
    if (!product.stock) return;

    const existingCart = JSON.parse(
      localStorage.getItem("jp_customer_cart") || "[]"
    );

    const existingProduct = existingCart.find(
      item => item.id === product.id
    );

    let updatedCart;

    if (existingProduct) {
      updatedCart = existingCart.map(item =>
        item.id === product.id
          ? { ...item, quantity: (item.quantity || 1) + 1 }
          : item
      );
    } else {
      updatedCart = [
        ...existingCart,
        { ...product, quantity: 1 }
      ];
    }

    localStorage.setItem(
      "jp_customer_cart",
      JSON.stringify(updatedCart)
    );

    alert(`${product.name} added to cart!`);
  };

  return (
    <div className="wishlist-section">

      <div className="wishlist-page-heading">
        <div>
          <h2>My Wishlist</h2>
          <p>Your favourite products, saved in one place.</p>
        </div>

        <div className="wishlist-count">
          <Heart size={17} />
          {wishlist.length} Saved Items
        </div>
      </div>

      {wishlist.length > 0 ? (
        <div className="wishlist-grid">

          {wishlist.map(product => (
            <div className="wishlist-product-card" key={product.id}>

              <div className="wishlist-product-image">

                <img
                  src={product.image}
                  alt={product.name}
                  loading="lazy"
                  onError={(e) => {
                    e.currentTarget.style.display = "none";
                  }}
                />

                <button
                  className="wishlist-remove-button"
                  onClick={() => removeProduct(product.id)}
                  aria-label={`Remove ${product.name} from wishlist`}
                  title="Remove from wishlist"
                >
                  <Heart size={18} fill="currentColor" />
                </button>

                <span className={
                  product.stock
                    ? "wishlist-stock available"
                    : "wishlist-stock unavailable"
                }>
                  {product.stock ? "In Stock" : "Out of Stock"}
                </span>

              </div>

              <div className="wishlist-product-info">

                <span className="wishlist-category">
                  {product.category}
                </span>

                <h3>{product.name}</h3>

                <div className="wishlist-price">
                  <strong>
                    ₹{product.price.toLocaleString("en-IN")}
                  </strong>

                  <del>
                    ₹{product.oldPrice.toLocaleString("en-IN")}
                  </del>
                </div>

                <button
                  className="wishlist-cart-button"
                  disabled={!product.stock}
                  onClick={() => addToCart(product)}
                >
                  <ShoppingCart size={17} />
                  {product.stock ? "Add to Cart" : "Currently Unavailable"}
                </button>

              </div>

            </div>
          ))}

        </div>
      ) : (
        <div className="wishlist-empty">

          <div className="wishlist-empty-icon">
            <Heart size={38} />
          </div>

          <h3>Your Wishlist is Empty</h3>

          <p>
            You haven't saved any products yet.
            Explore our store and save your favourites!
          </p>

          <a href="/products" className="wishlist-shop-button">
            Explore Products <ArrowRight size={16} />
          </a>

        </div>
      )}

    </div>
  );
};

export default WishlistSection;
